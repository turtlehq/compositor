#import <AppKit/AppKit.h>
#import <objc/runtime.h>

#include "forcetouch.h"

#include <QGuiApplication>
#include <QHash>
#include <QTimer>

// Qt's QNSView never implements pressureChangeWithEvent:, so trackpad pressure
// never reaches QML. We override that one selector on whatever NSView class the
// window uses, forward the event to the ForceTouch item attached to that view
// through an associated object, then call what was there before. Setting
// pressureConfiguration on the view is what makes AppKit deliver the events.

@interface SqForceBox : NSObject
@property (nonatomic, assign) ForceTouch *owner;
@end

@implementation SqForceBox
@end

namespace {

const void *kOwnerKey = &kOwnerKey;

QHash<Class, IMP> &originals() {
	static QHash<Class, IMP> map;
	return map;
}

void sqPressureChange(id self, SEL _cmd, NSEvent *event) {
	SqForceBox *box = objc_getAssociatedObject(self, kOwnerKey);
	ForceTouch *owner = box ? box.owner : nullptr;
	if (owner) owner->handlePressure(event.pressure, static_cast<int>(event.stage));
	const auto it = originals().constFind(object_getClass(self));
	if (it != originals().constEnd() && it.value()) {
		reinterpret_cast<void (*)(id, SEL, NSEvent *)>(it.value())(self, _cmd, event);
	}
}

void installHook(NSView *view) {
	Class cls = object_getClass(view);
	if (originals().contains(cls)) return;
	Method method = class_getInstanceMethod(cls, @selector(pressureChangeWithEvent:));
	if (!method) return;
	const IMP original = method_getImplementation(method);
	originals().insert(cls, original);
	class_replaceMethod(cls, @selector(pressureChangeWithEvent:), reinterpret_cast<IMP>(sqPressureChange), method_getTypeEncoding(method));
}

bool isCocoa() {
	return QGuiApplication::platformName().startsWith(QLatin1String("cocoa"));
}

} // namespace

ForceTouch::ForceTouch(QQuickItem *parent) : QQuickItem(parent) {}

ForceTouch::~ForceTouch() { detach(); }

bool ForceTouch::available() const { return isCocoa(); }

void ForceTouch::componentComplete() {
	QQuickItem::componentComplete();
	attach();
}

void ForceTouch::itemChange(ItemChange change, const ItemChangeData &data) {
	QQuickItem::itemChange(change, data);
	if (change == ItemSceneChange && isComponentComplete()) attach();
}

void ForceTouch::attach() {
	if (!isCocoa()) return;
	QQuickWindow *w = window();
	if (!w) {
		detach();
		return;
	}
	if (!w->handle() || !w->isVisible()) {
		// The NSView shows up with the first frame.
		connect(w, &QWindow::visibleChanged, this, [this](bool visible) {
			if (visible) attach();
		});
		QTimer::singleShot(0, this, [this] { attach(); });
		return;
	}
	NSView *view = (__bridge NSView *)reinterpret_cast<void *>(w->winId());
	if (!view) return;
	if ((__bridge void *)view == m_view) return;
	detach();
	m_window = w;
	m_view = (__bridge void *)view;
	installHook(view);
	if (@available(macOS 10.10.3, *)) {
		view.pressureConfiguration =
			[[NSPressureConfiguration alloc] initWithPressureBehavior:NSPressureBehaviorPrimaryDeepDrag];
	}
	SqForceBox *box = [SqForceBox new];
	box.owner = this;
	objc_setAssociatedObject(view, kOwnerKey, box, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}

void ForceTouch::detach() {
	if (!m_view) return;
	NSView *view = (__bridge NSView *)m_view;
	SqForceBox *box = objc_getAssociatedObject(view, kOwnerKey);
	if (box && box.owner == this) {
		box.owner = nullptr;
		objc_setAssociatedObject(view, kOwnerKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
		if (@available(macOS 10.10.3, *)) view.pressureConfiguration = nil;
	}
	m_view = nullptr;
	m_window = nullptr;
}

void ForceTouch::handlePressure(qreal pressure, int stage) {
	const bool deepBefore = m_stage >= 2;
	if (!qFuzzyCompare(m_pressure + 1.0, pressure + 1.0)) {
		m_pressure = pressure;
		emit pressureChanged();
	}
	if (stage != m_stage) {
		m_stage = stage;
		emit stageChanged();
		if (stage >= 2 && !deepBefore) emit deepPress();
		else if (stage < 2 && deepBefore) emit deepRelease();
	}
}

void ForceTouch::injectForTest(qreal pressure, int stage) { handlePressure(pressure, stage); }
