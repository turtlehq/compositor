#pragma once
#include <QObject>
#include <QString>
#include <qqmlregistration.h>

// Trackpad ticks through the `turtle-haptic` CLI (Linux FF_HAPTIC on the Apple
// MTP trackpad). Elsewhere, or without a writable trackpad, `available` is
// false and the wrapper does not call `pulse`.
class Haptic : public QObject {
	Q_OBJECT
	QML_ELEMENT
	Q_PROPERTY(bool available READ available CONSTANT)
	Q_PROPERTY(QString program READ program WRITE setProgram NOTIFY programChanged)

public:
	explicit Haptic(QObject *parent = nullptr);

	bool available() const { return m_available; }
	QString program() const { return m_program; }
	void setProgram(const QString &program);

	// Fire one pulse: waveform "press" | "release" | "deep", intensity 1..100.
	Q_INVOKABLE bool pulse(const QString &waveform = QStringLiteral("press"), int intensity = 100);

signals:
	void programChanged();

private:
	static bool detectTrackpad();

	bool m_available = false;
	QString m_program = QStringLiteral("turtle-haptic");
};
