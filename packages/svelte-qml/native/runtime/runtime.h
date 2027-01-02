#pragma once
#include <QObject>
#include <QString>
#include <QVariantList>
#include <QVariantMap>
#include <qqmlregistration.h>

#include "keychain.h"
#include "notifier.h"
#include "service_supervisor.h"

// SvelteQml.Runtime — the native seam behind `#platform`'s runtime services:
// portable per-OS paths, owner-only file helpers, OS keychain access, native
// notifications, token generation, and QProcess service supervision for the
// embedded TurtleOS runtime. Exposed to QML as `Runtime {}`.
class Runtime : public QObject {
	Q_OBJECT
	QML_ELEMENT
	Q_PROPERTY(bool available READ available CONSTANT)
	Q_PROPERTY(QString platform READ platform CONSTANT)
	Q_PROPERTY(QVariantMap paths READ paths CONSTANT)
	Q_PROPERTY(QString keychainBackend READ keychainBackend CONSTANT)
	Q_PROPERTY(bool notificationsAvailable READ notificationsAvailable CONSTANT)
	Q_PROPERTY(QString lastError READ lastError NOTIFY lastErrorChanged)

public:
	explicit Runtime(QObject *parent = nullptr);

	bool available() const { return true; }
	QString platform() const;
	QVariantMap paths() const { return m_paths; }
	QString keychainBackend() const { return m_keychain.backendName(); }
	bool notificationsAvailable() const { return m_notifier.available(); }
	QString lastError() const { return m_lastError; }

	Q_INVOKABLE QVariantMap resolvePaths() const;
	Q_INVOKABLE QVariantMap resolvePaths(const QVariantMap &overrides) const;
	Q_INVOKABLE bool ensureDir(const QString &path);
	Q_INVOKABLE bool ensureDir(const QString &path, int mode);
	Q_INVOKABLE bool writeFile(const QString &path, const QString &data);
	Q_INVOKABLE bool writeFile(const QString &path, const QString &data, int mode);
	Q_INVOKABLE QString readFile(const QString &path) const;
	Q_INVOKABLE bool fileExists(const QString &path) const;
	Q_INVOKABLE bool removeFile(const QString &path);
	Q_INVOKABLE QString fileMode(const QString &path) const;

	Q_INVOKABLE QString keychainRead(const QString &service, const QString &name) const;
	Q_INVOKABLE bool keychainWrite(const QString &service, const QString &name, const QString &value);
	Q_INVOKABLE bool keychainRemove(const QString &service, const QString &name);

	Q_INVOKABLE bool notify(const QString &title, const QString &body) const;
	Q_INVOKABLE bool notify(const QString &title, const QString &body, const QVariantMap &options) const;
	Q_INVOKABLE QString generateToken() const;
	Q_INVOKABLE QString generateToken(int bytes) const;
	Q_INVOKABLE QString env(const QString &name) const;

	Q_INVOKABLE bool spawnService(const QString &name, const QVariantMap &config);
	Q_INVOKABLE bool stopService(const QString &name);
	Q_INVOKABLE bool restartService(const QString &name);
	Q_INVOKABLE QString serviceState(const QString &name) const;
	Q_INVOKABLE QVariantList services() const;
	Q_INVOKABLE QVariantList serviceLogs(const QString &name) const;
	Q_INVOKABLE void stopAllServices();

signals:
	void lastErrorChanged();
	void serviceStateChanged(const QString &name, const QString &state);
	void serviceHealthChanged(const QString &name, bool healthy);
	void serviceLog(const QString &name, const QString &line);

private:
	void setError(const QString &message);

	QVariantMap m_paths;
	Keychain m_keychain;
	Notifier m_notifier;
	ServiceSupervisor m_services;
	QString m_lastError;
};
