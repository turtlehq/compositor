#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>

#include "glass.h"

#include <QGuiApplication>
#include <cmath>

// From back to front in one Mac window: what Qt draws for the page, then each
// panel's NSGlassEffectView, holding a small see-through Qt window that draws the
// panel's content. One such window for all panels would be simpler, but then text
// and glass drift apart by a frame or two while a panel moves.

// Holds something at the origin that Qt places by its position in the page.
@interface SqFlipped : NSView
@end
@implementation SqFlipped
- (BOOL)isFlipped { return YES; }
// Between panels, the mouse goes to the page below.
- (NSView *)hitTest:(NSPoint)point {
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
			if (now != parent() && now->parent() != parent()) return;
			setFlag(Qt::WindowDoesNotAcceptFocus, true);
			if (QQuickItem *item = contentItem()->scopedFocusItem()) item->setFocus(false);
		});
	}

	~Surface() override { disconnect(m_windows); }

	void takeKeys() {
		setFlag(Qt::WindowDoesNotAcceptFocus, false);
		takeKeysTo(this);
	}

	QQuickWindow *page() const { return m_panel ? m_panel->window() : nullptr; }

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
	QMetaObject::Connection m_windows;
};

// The view over a page that its panels are in.
class Layer : public QObject {
public:
	static Layer *of(QQuickWindow *window) {
		for (QObject *child : window->children())
			if (auto *layer = dynamic_cast<Layer *>(child)) return layer;
		return new Layer(window);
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
		});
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
		auto *glass = (__bridge NSGlassEffectView *)m_view;
		const bool shown = isVisible() && width() > 0 && height() > 0;
		if (!shown) {
			if (glass) glass.hidden = YES;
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
		if (!glass) {
			glass = [NSGlassEffectView new];
			m_view = (__bridge_retained void *)glass;
			glass.contentView = [SqFlipped new];
		}
		if (glass.superview != layer) [layer addSubview:glass];
		glass.frame = NSMakeRect(place.x(), place.y(), place.width(), place.height());
		glass.cornerRadius = std::min({m_radius, place.width() / 2, place.height() / 2});
		glass.alphaValue = opacity;
		glass.hidden = NO;

		// To Qt the content is a child of the page at its real place there, so that
		// positions, hovering and the like come out right. To the Mac it is inside
		// the glass, whose own origin is moved to match.
		NSView *box = glass.contentView;
		if (m_surface->parent() != m_window) m_surface->setParent(m_window);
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
	for (GlassPanel *panel : Layer::of(window())->panels) panel->sync();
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
