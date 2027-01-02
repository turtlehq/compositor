#pragma once
#include <QHash>
#include <QObject>
#include <QString>
#include <QStringList>
#include <QVariantList>
#include <QVariantMap>

class QNetworkAccessManager;

// Supervises local runtime services (the local Trellis hub and companion
// daemons) as child processes: spawn/stop/restart, merged log lines, optional
// HTTP health probes, and exponential-backoff crash restarts.
class ServiceSupervisor : public QObject {
	Q_OBJECT

public:
	explicit ServiceSupervisor(QObject *parent = nullptr);
	~ServiceSupervisor() override;

	// Config keys: program (required), args (string[]), env (map), cwd,
	// healthUrl, healthIntervalMs, healthTimeoutMs, restartDelayMs,
	// maxRestartDelayMs, maxRestarts (negative = unlimited), autoRestart,
	// stopTimeoutMs.
	bool spawnService(const QString &name, const QVariantMap &config);
	bool stopService(const QString &name);
	bool restartService(const QString &name);
	QString serviceState(const QString &name) const;
	QVariantList services() const;
	QVariantList serviceLogs(const QString &name) const;
	void stopAllServices();

	QString lastError() const { return m_lastError; }

signals:
	void serviceStateChanged(const QString &name, const QString &state);
	void serviceHealthChanged(const QString &name, bool healthy);
	void serviceLog(const QString &name, const QString &line);

private:
	struct Service;
	Service *find(const QString &name) const;
	void setError(const QString &message);
	void setState(Service *service, const QString &state);
	void setHealthy(Service *service, bool healthy);
	void emitLog(Service *service, const QString &line);
	void consumeOutput(Service *service);
	bool startProcess(Service *service);
	void scheduleRestart(Service *service);
	void probeHealth(Service *service);
	void handleFinished(Service *service, int exitCode, int exitStatus);
	void beginStop(Service *service, bool restartAfter);

	QHash<QString, Service *> m_services;
	QNetworkAccessManager *m_network = nullptr;
	QString m_lastError;
};
