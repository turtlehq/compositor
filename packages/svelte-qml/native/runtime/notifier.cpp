#include "notifier.h"

#include <QFileInfo>
#include <QProcess>
#include <QStandardPaths>
#include <QStringList>

namespace {

QString forcedBackend() {
	return qEnvironmentVariable("TURTLE_NOTIFY_BACKEND").trimmed().toLower();
}

QString commandOverride() {
	return qEnvironmentVariable("TURTLE_NOTIFY_COMMAND").trimmed();
}

QString escapeAppleScript(QString s) {
	s.replace(QLatin1Char('\\'), QStringLiteral("\\\\"));
	s.replace(QLatin1Char('"'), QStringLiteral("\\\""));
	s.replace(QChar(0x0a), QStringLiteral("\\n"));
	s.replace(QChar(0x0d), QStringLiteral(" "));
	return s;
}

QString escapePowerShell(QString s) {
	s.replace(QLatin1Char('\''), QStringLiteral("''"));
	s.replace(QChar(0x0a), QStringLiteral(" "));
	s.replace(QChar(0x0d), QStringLiteral(" "));
	return s;
}

bool isExecutableFile(const QString &path) {
	if (path.isEmpty()) return false;
	if (path.contains(QLatin1Char('/')) || path.contains(QLatin1Char('\\'))) return QFileInfo::exists(path);
	return !QStandardPaths::findExecutable(path).isEmpty();
}

} // namespace

bool Notifier::available() const {
	const QString forced = forcedBackend();
	if (forced == QStringLiteral("none")) return false;
	if (forced == QStringLiteral("command")) return isExecutableFile(commandOverride());
#if defined(Q_OS_MACOS)
	return QFileInfo::exists(QStringLiteral("/usr/bin/osascript"));
#elif defined(Q_OS_WIN)
	return !QStandardPaths::findExecutable(QStringLiteral("powershell")).isEmpty()
		|| !QStandardPaths::findExecutable(QStringLiteral("pwsh")).isEmpty();
#else
	return !QStandardPaths::findExecutable(QStringLiteral("notify-send")).isEmpty()
		|| !QStandardPaths::findExecutable(QStringLiteral("omarchy")).isEmpty();
#endif
}

bool Notifier::notify(const QString &title, const QString &body, const QVariantMap &options) const {
	if (title.trimmed().isEmpty()) return false;
	if (!available()) return false;
	const QString forced = forcedBackend();
	if (forced == QStringLiteral("command")) {
		return QProcess::startDetached(commandOverride(), {title, body});
	}

#if defined(Q_OS_MACOS)
	const QString script = QStringLiteral("display notification \"%1\" with title \"%2\"")
		.arg(escapeAppleScript(body), escapeAppleScript(title));
	return QProcess::startDetached(QStringLiteral("/usr/bin/osascript"), {QStringLiteral("-e"), script});
#elif defined(Q_OS_WIN)
	const QString psForWin = QStringLiteral(
		"[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null;"
		"$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);"
		"$texts = $xml.GetElementsByTagName('text');"
		"$texts.Item(0).AppendChild($xml.CreateTextNode('%1')) > $null;"
		"$texts.Item(1).AppendChild($xml.CreateTextNode('%2')) > $null;"
		"$toast = [Windows.UI.Notifications.ToastNotification]::new($xml);"
		"[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('TurtleOS Horizon').Show($toast);")
		.arg(escapePowerShell(title), escapePowerShell(body));
	// -EncodedCommand takes base64 UTF-16LE, keeping title/body out of argv.
	QByteArray utf16;
	const QString command = psForWin;
	utf16.reserve(command.size() * 2);
	for (const QChar ch : command) {
		utf16.append(static_cast<char>(ch.unicode() & 0xff));
		utf16.append(static_cast<char>((ch.unicode() >> 8) & 0xff));
	}
	const QString program = !QStandardPaths::findExecutable(QStringLiteral("powershell")).isEmpty()
		? QStringLiteral("powershell")
		: QStringLiteral("pwsh");
	return QProcess::startDetached(program, {
		QStringLiteral("-NoProfile"),
		QStringLiteral("-NonInteractive"),
		QStringLiteral("-EncodedCommand"),
		QString::fromLatin1(utf16.toBase64()),
	});
#else
	const QString urgency = options.value(QStringLiteral("urgency"), QStringLiteral("normal")).toString();
	QString program;
	QStringList args;
	if (!QStandardPaths::findExecutable(QStringLiteral("notify-send")).isEmpty()) {
		program = QStringLiteral("notify-send");
		args << QStringLiteral("-a") << QStringLiteral("Horizon");
		if (urgency == QStringLiteral("low") || urgency == QStringLiteral("critical")) {
			args << QStringLiteral("-u") << urgency;
		}
		args << title;
		if (!body.isEmpty()) args << body;
	} else if (!QStandardPaths::findExecutable(QStringLiteral("omarchy")).isEmpty()) {
		program = QStringLiteral("omarchy");
		args << QStringLiteral("notification") << QStringLiteral("send") << title;
		if (!body.isEmpty()) args << body;
	} else {
		return false;
	}
	return QProcess::startDetached(program, args);
#endif
}
