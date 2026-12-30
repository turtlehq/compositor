#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>

#include "glass.h"

#include <QGuiApplication>
#include <QTimer>
#include <algorithm>
#include <cmath>

// From back to front in one Mac window: what Qt draws for the page, then each
// panel's NSGlassEffectView, holding a small see-through Qt window that draws the
// panel's content. One such window for all panels would be simpler, but then text
// and glass drift apart by a frame or two while a panel moves.

// Holds something at the origin that Qt places by its position in the page.
@interface SqFlipped : NSView
@property BOOL ignoresMouse;
@end
@implementation SqFlipped
- (BOOL)isFlipped { return YES; }
// Between panels, the mouse goes to the page below.
- (NSView *)hitTest:(NSPoint)point {
	if (self.ignoresMouse) return nil;
	NSView *hit = [super hitTest:point];
	return hit == self ? nil : hit;
}
@end

static NSView *viewOf(QWindow *window) {
	return (__bridge NSView *)reinterpret_cast<void *>(window->winId());
}

static void takeKeysTo(QWindow *window) {
	if (!window || !window->handle()) return;
	NSView *view = viewOf(window);
	if (view.window.firstResponder != view) [view.window makeFirstResponder:view];
}

// The Qt window that draws a panel's content. A press on it leaves the keys where
// they are, as a press on a page's background does, unless the press gave
// something in it the focus.
class Surface : public QQuickWindow {
public:
	explicit Surface(GlassPanel *panel) : m_panel(panel) {
		static int count = 0;
		contentItem()->setObjectName(QStringLiteral("glass%1").arg(++count));
		setColor(Qt::transparent);
		setFlags(Qt::FramelessWindowHint | Qt::WindowDoesNotAcceptFocus);
		m_windows = connect(qGuiApp, &QGuiApplication::focusWindowChanged, this, [this](QWindow *now) {
			if (!now || now == this || (flags() & Qt::WindowDoesNotAcceptFocus)) return;
			auto *other = dynamic_cast<Surface *>(now);
			if ((other ? other->page() : now) != page()) return;
			setFlag(Qt::WindowDoesNotAcceptFocus, true);
			if (QQuickItem *item = contentItem()->scopedFocusItem()) item->setFocus(false);
		});
	}

	~Surface() override {
		disconnect(m_windows);
		// If this had the keys, nothing has them now. The page gets them back, but only
		// once whatever is going has gone, as panels in panels go in any order.
		if (QQuickWindow *to = page()) QTimer::singleShot(0, to, [to] {
			if (!to->handle()) return;
			NSView *view = viewOf(to);
			if (view.window && view.window.firstResponder == view.window) [view.window makeFirstResponder:view];
			// Qt makes the page its focus window when a focused window in it is destroyed, and
			// doesn't tell the page.
			if (QGuiApplication::focusWindow() != to || to->activeFocusItem()) return;
			QFocusEvent in(QEvent::FocusIn);
			QCoreApplication::sendEvent(to, &in);
		});
	}

	void takeKeys() {
		setFlag(Qt::WindowDoesNotAcceptFocus, false);
		takeKeysTo(this);
	}

	// The app's window, also from a panel that is on another panel.
	QQuickWindow *page() const {
		QQuickWindow *window = m_panel ? m_panel->window() : nullptr;
		auto *around = dynamic_cast<Surface *>(window);
		// The panel around this one can be gone first, so keep what it was.
		if (window) m_page = around ? around->page() : window;
		return m_page;
	}

protected:
	bool event(QEvent *event) override {
		if (event->type() != QEvent::MouseButtonPress && event->type() != QEvent::TouchBegin) return QQuickWindow::event(event);
		QPointer<Surface> self(this);
		QQuickItem *before = contentItem()->scopedFocusItem();
		const bool taken = QQuickWindow::event(event);
		if (!self) return taken;
		QQuickItem *now = contentItem()->scopedFocusItem();
		if (now && now != before) takeKeys();
		return taken;
	}

private:
	QPointer<GlassPanel> m_panel;
	mutable QPointer<QQuickWindow> m_page;
	QMetaObject::Connection m_windows;
};

// The view over a page that its panels are in.
class Layer : public QObject {
public:
	static Layer *find(QQuickWindow *window) {
		for (QObject *child : window->children())
			if (auto *layer = dynamic_cast<Layer *>(child)) return layer;
		return nullptr;
	}
	static Layer *of(QQuickWindow *window) {
		Layer *layer = find(window);
		return layer ? layer : new Layer(window);
	}

	void sync() {
		for (GlassPanel *panel : panels) panel->sync();
		stack();
		for (GlassPanel *panel : panels)
			if (Layer *inner = panel->surface() ? find(panel->surface()) : nullptr) inner->sync();
	}

	// What Qt would draw later is on top.
	void stack() {
		if (panels.size() < 2) return;
		QList<GlassPanel *> sorted = panels;
		std::stable_sort(sorted.begin(), sorted.end(), isBelow);
		if (sorted == panels) return;
		panels = sorted;
		[m_view sortSubviewsUsingFunction:order context:&panels];
	}

	// Qt can make a new view for the page, so look each time.
	NSView *view() {
		NSView *page = viewOf(m_window);
		if (m_view.superview != page) {
			m_view.frame = page.bounds;
			[page addSubview:m_view];
		}
		return m_view;
	}

	QList<GlassPanel *> panels;

private:
	explicit Layer(QQuickWindow *window) : QObject(window), m_window(window) {
		m_view = [SqFlipped new];
		m_view.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
		// What is around a panel can move it too, so look at each in every frame.
		connect(window, &QQuickWindow::afterAnimating, this, [this] {
			for (GlassPanel *panel : panels) panel->sync();
			stack();
		});
	}

	static bool isBelow(GlassPanel *a, GlassPanel *b) {
		const QList<QQuickItem *> pathA = path(a), pathB = path(b);
		for (qsizetype i = 1; i < std::min(pathA.size(), pathB.size()); i++) {
			if (pathA[i] == pathB[i]) continue;
			if (pathA[i]->z() != pathB[i]->z()) return pathA[i]->z() < pathB[i]->z();
			const QList<QQuickItem *> siblings = pathA[i - 1]->childItems();
			return siblings.indexOf(pathA[i]) < siblings.indexOf(pathB[i]);
		}
		return pathA.size() < pathB.size();
	}
	static QList<QQuickItem *> path(QQuickItem *item) {
		QList<QQuickItem *> list;
		for (; item; item = item->parentItem()) list.prepend(item);
		return list;
	}
	static NSComparisonResult order(NSView *a, NSView *b, void *context) {
		const auto &panels = *static_cast<QList<GlassPanel *> *>(context);
		const auto at = [&](NSView *view) {
			for (qsizetype i = 0; i < panels.size(); i++) if (panels[i]->view() == (__bridge void *)view) return i;
			return qsizetype(-1);
		};
		return at(a) < at(b) ? NSOrderedAscending : at(a) > at(b) ? NSOrderedDescending : NSOrderedSame;
	}

	~Layer() override { [m_view removeFromSuperview]; }

	QQuickWindow *m_window;
	NSView *m_view;
};

GlassPanel::GlassPanel(QQuickItem *parent) : QQuickItem(parent) {
	m_surface = new Surface(this);
	connect(this, &GlassPanel::changed, this, &GlassPanel::sync);
}

GlassPanel::~GlassPanel() {
	moveTo(nullptr);
	if (m_surface) {
		m_surface->hide();
		m_surface->deleteLater();
	}
	if (m_view) [(__bridge_transfer NSView *)m_view removeFromSuperview];
}

QQuickItem *GlassPanel::content() const { return m_surface ? m_surface->contentItem() : nullptr; }
QQuickWindow *GlassPanel::surface() const { return m_surface; }

void GlassPanel::takeKeys() {
	if (m_surface) m_surface->takeKeys();
}

void GlassPanel::componentComplete() {
	QQuickItem::componentComplete();
	moveTo(window());
}

void GlassPanel::itemChange(ItemChange change, const ItemChangeData &data) {
	QQuickItem::itemChange(change, data);
	if (change == ItemSceneChange && isComponentComplete()) moveTo(data.window);
	else if (change == ItemVisibleHasChanged || change == ItemOpacityHasChanged) sync();
}

void GlassPanel::geometryChange(const QRectF &now, const QRectF &before) {
	QQuickItem::geometryChange(now, before);
	sync();
}

void GlassPanel::moveTo(QQuickWindow *window) {
	if (window == m_window) return;
	if (m_window) Layer::of(m_window)->panels.removeOne(this);
	m_window = window;
	if (!window) {
		if (m_view) ((__bridge NSView *)m_view).hidden = YES;
		return;
	}
	Layer::of(window)->panels.append(this);
	sync();
}

void GlassPanel::sync() {
	if (!m_window || !m_window->handle() || !m_surface || !isComponentComplete()) return;
	if (@available(macOS 26.0, *)) {
		NSView *view = (__bridge NSView *)m_view;
		const bool shown = isVisible() && width() > 0 && height() > 0;
		if (!shown) {
			if (view) view.hidden = YES;
			return;
		}

		const QRectF place = mapRectToScene(boundingRect());
		// Qt windows are in whole pixels. The content is bigger rather than cut off.
		const QRect whole(QPoint(std::floor(place.x()), std::floor(place.y())), QSize(std::ceil(width()), std::ceil(height())));
		double opacity = 1;
		for (const QQuickItem *item = this; item; item = item->parentItem()) opacity *= item->opacity();

		[CATransaction begin];
		[CATransaction setDisableActions:YES];
		NSView *layer = Layer::of(m_window)->view();
		if (!view) {
			if (m_glass) {
				NSGlassEffectView *made = [NSGlassEffectView new];
				made.contentView = [SqFlipped new];
				view = made;
			} else {
				view = [SqFlipped new];
				view.wantsLayer = YES;
			}
			m_view = (__bridge_retained void *)view;
		}
		if (view.superview != layer) [layer addSubview:view];
		view.frame = NSMakeRect(place.x(), place.y(), place.width(), place.height());
		view.alphaValue = opacity;
		view.hidden = NO;
		SqFlipped *box = nil;
		if (m_glass) {
			auto *glass = (NSGlassEffectView *)view;
			glass.cornerRadius = std::min({m_radius, place.width() / 2, place.height() / 2});
			glass.tintColor = m_tint.alpha() == 0 ? nil
				: [NSColor colorWithSRGBRed:m_tint.redF() green:m_tint.greenF() blue:m_tint.blueF() alpha:m_tint.alphaF()];
			box = (SqFlipped *)glass.contentView;
		} else {
			box = (SqFlipped *)view;
		}
		box.ignoresMouse = !m_mouse;
		if (m_surface->flags().testFlag(Qt::WindowTransparentForInput) == m_mouse) m_surface->setFlag(Qt::WindowTransparentForInput, !m_mouse);

		// To Qt the content is a child of the page at its real place there, so that
		// positions, hovering and the like come out right. To the Mac it is inside
		// the glass, whose own origin is moved to match.
		// A panel that is growing into place takes its content along.
		m_surface->contentItem()->setTransformOrigin(QQuickItem::TopLeft);
		m_surface->contentItem()->setScale(place.width() / width());
		if (m_surface->parent() != m_window) m_surface->setParent(m_window);
		m_surface->page(); // Remembered for when the panel goes.
		if (m_surface->geometry() != whole) m_surface->setGeometry(whole);
		if (!m_surface->isVisible()) m_surface->show();
		NSView *content = viewOf(m_surface);
		if (content.superview != box) [box addSubview:content];
		[box setBoundsOrigin:NSMakePoint(whole.x(), whole.y())];
		[CATransaction commit];
	}
}

GlassHost::GlassHost(QQuickItem *parent) : QQuickItem(parent) {
	m_windows = connect(qGuiApp, &QGuiApplication::focusWindowChanged, this, &GlassHost::update);
	m_window = connect(this, &QQuickItem::windowChanged, this, &GlassHost::update);
}

// Qt still sends these while it takes the item apart, after this.
GlassHost::~GlassHost() {
	disconnect(m_following);
	disconnect(m_windows);
	disconnect(m_window);
}

bool GlassHost::available() {
	if (QGuiApplication::platformName() != QLatin1String("cocoa")) return false;
	if (@available(macOS 26.0, *)) return true;
	return false;
}

void GlassHost::takeKeys() {
	takeKeysTo(window());
}

void GlassHost::sync() {
	if (!window()) return;
	Layer::of(window())->sync();
}

void GlassHost::update() {
	disconnect(m_following);
	auto *focused = qobject_cast<QQuickWindow *>(QGuiApplication::focusWindow());
	if (auto *surface = dynamic_cast<Surface *>(focused); surface && surface->page() != window()) focused = nullptr;
	else if (!surface && focused != window()) focused = nullptr;
	if (focused) m_following = connect(focused, &QQuickWindow::activeFocusItemChanged, this, &GlassHost::update);
	QQuickItem *item = focused ? focused->activeFocusItem() : nullptr;
	if (item == m_focused) return;
	m_focused = item;
	emit focusedItemChanged();
}
