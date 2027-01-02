#pragma once
#include <QPointer>
#include <QQuickItem>
#include <QQuickWindow>
#include <qqmlregistration.h>

// Mac trackpad pressure as the QML type SvelteQml.Haptic ForceTouch.
// Qt's QNSView drops NSEventTypePressure, so the Mac build installs a
// pressureChangeWithEvent: hook on the window's NSView and asks for the
// primary deep-drag behavior: stage 1 on mouse down, stage 2 at a Force Click,
// held through the drag until release. Elsewhere `available` is false.
class ForceTouch : public QQuickItem {
	Q_OBJECT
	QML_ELEMENT
	Q_PROPERTY(bool available READ available CONSTANT)
	Q_PROPERTY(qreal pressure READ pressure NOTIFY pressureChanged)
	Q_PROPERTY(int stage READ stage NOTIFY stageChanged)

public:
	explicit ForceTouch(QQuickItem *parent = nullptr);
	~ForceTouch() override;

	bool available() const;
	qreal pressure() const { return m_pressure; }
	int stage() const { return m_stage; }

	// From the native hook, or injectForTest.
	void handlePressure(qreal pressure, int stage);
	Q_INVOKABLE void injectForTest(qreal pressure, int stage);

signals:
	void pressureChanged();
	void stageChanged();
	// Entered stage 2 (Force Click), and left it (or released).
	void deepPress();
	void deepRelease();

protected:
	void componentComplete() override;
	void itemChange(ItemChange change, const ItemChangeData &data) override;

private:
	void attach();
	void detach();

	QPointer<QQuickWindow> m_window;
	void *m_view = nullptr; // NSView*
	qreal m_pressure = 0;
	int m_stage = 0;
};
