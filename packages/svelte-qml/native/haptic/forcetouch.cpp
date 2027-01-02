// Non-Mac stub: no pressure hardware bridge, the QML type still exists so the
// import and the JS bridge stay cross-platform.
#include "forcetouch.h"

#ifndef Q_OS_MACOS
ForceTouch::ForceTouch(QQuickItem *parent) : QQuickItem(parent) {}
ForceTouch::~ForceTouch() = default;

bool ForceTouch::available() const { return false; }

void ForceTouch::componentComplete() { QQuickItem::componentComplete(); }

void ForceTouch::itemChange(ItemChange change, const ItemChangeData &data) {
	QQuickItem::itemChange(change, data);
}

void ForceTouch::attach() {}
void ForceTouch::detach() {}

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
#endif
