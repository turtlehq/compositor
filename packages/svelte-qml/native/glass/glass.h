#pragma once
#include <QPointer>
#include <QQuickItem>
#include <QQuickWindow>
#include <qqmlregistration.h>

class Surface;

// Apple's glass, over the page, in the place of this item. What goes on the glass
// goes into `content`, which is the root of a small Qt window of its own. With `glass`
// off it is only that window, for what has to be above other glass.
class GlassPanel : public QQuickItem {
	Q_OBJECT
	QML_ELEMENT
	Q_PROPERTY(qreal radius MEMBER m_radius NOTIFY changed)
	Q_PROPERTY(bool glass MEMBER m_glass NOTIFY changed)
	// Mixed into the glass. Transparent leaves it clear.
	Q_PROPERTY(QColor tint MEMBER m_tint NOTIFY changed)
	// Off lets the mouse through to what is below.
	Q_PROPERTY(bool mouse MEMBER m_mouse NOTIFY changed)
	Q_PROPERTY(QQuickItem *content READ content CONSTANT)

public:
	explicit GlassPanel(QQuickItem *parent = nullptr);
	~GlassPanel() override;

	QQuickItem *content() const;
	QQuickWindow *surface() const;
	void *view() const { return m_view; }
	// Send keys to what has the focus in `content`.
	Q_INVOKABLE void takeKeys();
	void sync();

signals:
	void changed();

protected:
	void componentComplete() override;
	void itemChange(ItemChange change, const ItemChangeData &data) override;
	void geometryChange(const QRectF &now, const QRectF &before) override;

private:
	void moveTo(QQuickWindow *window);

	qreal m_radius = 0;
	bool m_glass = true;
	bool m_mouse = true;
	QColor m_tint = Qt::transparent;
	QPointer<Surface> m_surface;
	QPointer<QQuickWindow> m_window; // the page
	void *m_view = nullptr; // NSGlassEffectView, or a plain one
};

// What the page has to know: whether there is glass here, and which item has the
// focus, in the page or on any of its panels.
class GlassHost : public QQuickItem {
	Q_OBJECT
	QML_ELEMENT
	Q_PROPERTY(bool available READ available CONSTANT)
	Q_PROPERTY(QQuickItem *focusedItem READ focusedItem NOTIFY focusedItemChanged)

public:
	explicit GlassHost(QQuickItem *parent = nullptr);
	~GlassHost() override;

	static bool available();
	QQuickItem *focusedItem() const { return m_focused; }
	// Send keys to what has the focus in the page.
	Q_INVOKABLE void takeKeys();
	// Put every panel where it is in the page now, without waiting for the next frame.
	Q_INVOKABLE void sync();

signals:
	void focusedItemChanged();

private:
	void update();

	QPointer<QQuickItem> m_focused;
	QMetaObject::Connection m_following, m_windows, m_window;
};
