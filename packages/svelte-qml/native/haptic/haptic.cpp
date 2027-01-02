#include "haptic.h"

#include <QDir>
#include <QFile>
#include <QProcess>
#include <QStringList>
#ifdef Q_OS_LINUX
#include <unistd.h>
#endif

#ifdef Q_OS_MACOS
// haptic.mm
bool macHapticPulse(const QString &waveform);
#endif

namespace {
const QStringList kTrackpadNames = {
	QStringLiteral("Apple MTP multi-touch"),
};
}

Haptic::Haptic(QObject *parent) : QObject(parent), m_available(detectTrackpad()) {}

bool Haptic::detectTrackpad() {
#ifdef Q_OS_LINUX
	// Same sysfs lookup as packages/turtle-haptic/src/turtle_haptic.py.
	QDir input(QStringLiteral("/sys/class/input"));
	const QStringList events = input.entryList(
		QStringList{QStringLiteral("event*")},
		QDir::Dirs | QDir::NoDotAndDotDot,
		QDir::Name
	);
	for (const QString &event : events) {
		QFile name(QStringLiteral("/sys/class/input/%1/device/name").arg(event));
		if (!name.open(QIODevice::ReadOnly | QIODevice::Text)) continue;
		const QString text = QString::fromUtf8(name.readAll()).trimmed();
		if (!kTrackpadNames.contains(text)) continue;
		const QString dev = QStringLiteral("/dev/input/%1").arg(event);
		// access() sees the udev uaccess ACL; without it the CLI needs sudo,
		// which a detached pulse cannot do.
		return QFile::exists(dev) && ::access(QFile::encodeName(dev).constData(), W_OK) == 0;
	}
#elif defined(Q_OS_MACOS)
	// NSHapticFeedbackManager is public AppKit: it ticks on a Force Touch
	// trackpad and is a no-op on hardware without one. There is no public probe.
	return true;
#else
	// turtle-haptic is Linux-only; other hosts have no bridge.
#endif
	return false;
}

void Haptic::setProgram(const QString &program) {
	if (program == m_program) return;
	m_program = program;
	emit programChanged();
}

bool Haptic::pulse(const QString &waveform, int intensity) {
	static const QStringList waves = {
		QStringLiteral("press"),
		QStringLiteral("release"),
		QStringLiteral("deep"),
	};
	if (!waves.contains(waveform)) return false;
#ifdef Q_OS_MACOS
	return macHapticPulse(waveform);
#else
	if (m_program.isEmpty()) return false;
	const int clamped = qBound(1, intensity, 100);
	return QProcess::startDetached(m_program, {
		QStringLiteral("-q"),
		QStringLiteral("pulse"),
		waveform,
		QStringLiteral("-i"),
		QString::number(clamped),
	});
#endif
}
