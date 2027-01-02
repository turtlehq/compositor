#pragma once
#include <QString>
#include <QVariantMap>

// Native toast capability. Linux: notify-send (or `omarchy` when present),
// macOS: osascript/Notification Center, Windows: PowerShell toast. Tests can
// force `TURTLE_NOTIFY_BACKEND=none|command` with `TURTLE_NOTIFY_COMMAND`.
class Notifier {
public:
	bool available() const;
	bool notify(const QString &title, const QString &body, const QVariantMap &options = {}) const;
};
