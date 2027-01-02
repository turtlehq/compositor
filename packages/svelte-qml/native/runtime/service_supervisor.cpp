#include "service_supervisor.h"

#include <QDir>
#include <QFileInfo>
#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QProcess>
#include <QProcessEnvironment>
#include <QTimer>
#include <QUrl>
#include <QtGlobal>

#include <algorithm>

struct ServiceSupervisor::Service {
	QString name;
	QString program;
	QStringList args;
	QVariantMap env;
	QString cwd;
	QString healthUrl;
	int healthIntervalMs = 2000;
	int healthTimeoutMs = 1500;
	int restartDelayMs = 500;
	int maxRestartDelayMs = 10000;
	int maxRestarts = 5;
	bool autoRestart = true;
	int stopTimeoutMs = 3000;

	QString state = QStringLiteral("stopped");
	bool healthy = false;
	int restarts = 0;
	bool stopping = false;
	bool restartAfterStop = false;
	bool launched = false;

	QProcess *process = nullptr;
	QTimer *healthTimer = nullptr;
	QTimer *restartTimer = nullptr;
	QTimer *stopTimer = nullptr;
	QNetworkReply *healthReply = nullptr;
	QByteArray lineBuffer;
	QStringList logs;

	~Service() {
		if (healthTimer) healthTimer->stop();
		if (restartTimer) restartTimer->stop();
		if (stopTimer) stopTimer->stop();
		if (healthReply) {
			healthReply->disconnect();
			healthReply->abort();
			healthReply->deleteLater();
			healthReply = nullptr;
		}
		if (process) {
			process->disconnect();
			if (process->state() != QProcess::NotRunning) {
				process->kill();
				process->waitForFinished(500);
			}
			delete process;
			process = nullptr;
		}
		delete healthTimer;
		delete restartTimer;
		delete stopTimer;
	}
};

namespace {

int intValue(const QVariantMap &map, const QString &key, int fallback) {
	if (!map.contains(key)) return fallback;
	bool ok = false;
	const int value = map.value(key).toInt(&ok);
	return ok ? value : fallback;
}

bool boolValue(const QVariantMap &map, const QString &key, bool fallback) {
	if (!map.contains(key)) return fallback;
	return map.value(key).toBool();
}

QStringList stringListValue(const QVariant &value) {
	QStringList out;
	if (value.typeId() == QMetaType::QStringList) {
		out = value.toStringList();
	} else {
		const QVariantList list = value.toList();
		for (const QVariant &item : list) out << item.toString();
	}
	return out;
}

QVariantMap stringMapValue(const QVariant &value) {
	QVariantMap out;
	const QVariantMap map = value.toMap();
	for (auto it = map.constBegin(); it != map.constEnd(); ++it) {
		out.insert(it.key(), it.value().toString());
	}
	return out;
}

} // namespace

ServiceSupervisor::ServiceSupervisor(QObject *parent) : QObject(parent) {
	m_network = new QNetworkAccessManager(this);
}

ServiceSupervisor::~ServiceSupervisor() {
	const auto values = m_services.values();
	for (Service *service : values) {
		if (service->process && service->process->state() != QProcess::NotRunning) {
			service->process->kill();
			service->process->waitForFinished(1000);
		}
		if (service->healthReply) {
			service->healthReply->disconnect();
			service->healthReply->abort();
			delete service->healthReply;
			service->healthReply = nullptr;
		}
		delete service;
	}
	m_services.clear();
}

ServiceSupervisor::Service *ServiceSupervisor::find(const QString &name) const {
	return m_services.value(name, nullptr);
}

void ServiceSupervisor::setError(const QString &message) {
	m_lastError = message;
}

void ServiceSupervisor::setState(Service *service, const QString &state) {
	if (!service || service->state == state) return;
	service->state = state;
	emit serviceStateChanged(service->name, state);
}

void ServiceSupervisor::setHealthy(Service *service, bool healthy) {
	if (!service || service->healthy == healthy) return;
	service->healthy = healthy;
	emit serviceHealthChanged(service->name, healthy);
}

void ServiceSupervisor::emitLog(Service *service, const QString &line) {
	if (!service) return;
	if (service->logs.size() >= 500) service->logs.removeFirst();
	service->logs << line;
	emit serviceLog(service->name, line);
}

void ServiceSupervisor::consumeOutput(Service *service) {
	if (!service || !service->process) return;
	service->lineBuffer += service->process->readAllStandardOutput();
	int newline = service->lineBuffer.indexOf('\n');
	while (newline >= 0) {
		QByteArray raw = service->lineBuffer.left(newline);
		service->lineBuffer.remove(0, newline + 1);
		if (raw.endsWith('\r')) raw.chop(1);
		emitLog(service, QString::fromUtf8(raw));
		newline = service->lineBuffer.indexOf('\n');
	}
	if (service->lineBuffer.size() > 65536) {
		// A process writing without newlines should not grow the buffer forever.
		emitLog(service, QString::fromUtf8(service->lineBuffer));
		service->lineBuffer.clear();
	}
}

bool ServiceSupervisor::startProcess(Service *service) {
	if (!service) return false;
	QProcess *process = service->process;
	if (!process) return false;
	service->stopping = false;
	service->lineBuffer.clear();
	if (process->state() != QProcess::NotRunning) {
		setError(QStringLiteral("service %1 is already running").arg(service->name));
		return false;
	}
	QProcessEnvironment env = QProcessEnvironment::systemEnvironment();
	const QVariantMap extra = service->env;
	for (auto it = extra.constBegin(); it != extra.constEnd(); ++it) {
		env.insert(it.key(), it.value().toString());
	}
	process->setProcessEnvironment(env);
	if (!service->cwd.isEmpty()) process->setWorkingDirectory(service->cwd);
	process->setProgram(service->program);
	process->setArguments(service->args);
	service->launched = false;
	setState(service, QStringLiteral("starting"));
	setHealthy(service, false);
	process->start();
	return true;
}

void ServiceSupervisor::scheduleRestart(Service *service) {
	if (!service) return;
	if (!service->autoRestart || service->maxRestarts == 0
		|| (service->maxRestarts > 0 && service->restarts >= service->maxRestarts)) {
		setState(service, QStringLiteral("failed"));
		return;
	}
	if (service->maxRestarts > 0) service->restarts += 1;
	setState(service, QStringLiteral("backoff"));
	const int shift = std::min(std::max(service->restarts - 1, 0), 10);
	const int delay = std::min(service->restartDelayMs * (1 << shift), service->maxRestartDelayMs);
	emitLog(service, QStringLiteral("exited; restarting in %1 ms").arg(delay));
	service->restartTimer->start(std::max(delay, 10));
}

void ServiceSupervisor::probeHealth(Service *service) {
	if (!service || service->healthUrl.isEmpty()) return;
	if (service->healthReply) return;
	if (service->stopping) return;
	QNetworkRequest request{QUrl(service->healthUrl)};
	request.setTransferTimeout(std::max(service->healthTimeoutMs, 100));
	QNetworkReply *reply = m_network->get(request);
	service->healthReply = reply;
	connect(reply, &QNetworkReply::finished, this, [this, service, reply]() {
		if (service->healthReply == reply) service->healthReply = nullptr;
		reply->deleteLater();
		const int status = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
		const bool ok = reply->error() == QNetworkReply::NoError && status >= 200 && status < 300;
		if (ok) {
			setHealthy(service, true);
			if (service->state == QStringLiteral("starting") || service->state == QStringLiteral("unhealthy")) {
				setState(service, QStringLiteral("running"));
			}
		} else {
			setHealthy(service, false);
			if (service->state == QStringLiteral("running") || service->state == QStringLiteral("starting")) {
				setState(service, QStringLiteral("unhealthy"));
			}
		}
	});
}

void ServiceSupervisor::handleFinished(Service *service, int exitCode, int exitStatus) {
	if (!service) return;
	consumeOutput(service);
	if (!service->lineBuffer.isEmpty()) {
		emitLog(service, QString::fromUtf8(service->lineBuffer));
		service->lineBuffer.clear();
	}
	if (service->healthTimer) service->healthTimer->stop();
	if (service->stopTimer) service->stopTimer->stop();
	if (service->healthReply) {
		QNetworkReply *reply = service->healthReply;
		service->healthReply = nullptr;
		reply->disconnect();
		reply->abort();
		reply->deleteLater();
	}
	setHealthy(service, false);

	if (service->restartAfterStop) {
		service->stopping = false;
		service->restartAfterStop = false;
		service->restarts = 0;
		startProcess(service);
		return;
	}
	if (service->stopping) {
		service->stopping = false;
		setState(service, QStringLiteral("stopped"));
		return;
	}
	emitLog(service, QStringLiteral("process exited (code %1, status %2)").arg(exitCode).arg(exitStatus));
	scheduleRestart(service);
}

void ServiceSupervisor::beginStop(Service *service, bool restartAfter) {
	if (!service) return;
	service->restartAfterStop = restartAfter;
	if (service->restartTimer) service->restartTimer->stop();
	if (service->healthTimer) service->healthTimer->stop();
	if (service->healthReply) {
		QNetworkReply *reply = service->healthReply;
		service->healthReply = nullptr;
		reply->disconnect();
		reply->abort();
		reply->deleteLater();
	}
	service->stopping = !restartAfter;
	if (!restartAfter && service->process && service->process->state() == QProcess::NotRunning) {
		service->stopping = false;
		service->restartAfterStop = false;
		setHealthy(service, false);
		setState(service, QStringLiteral("stopped"));
		return;
	}
	if (restartAfter && service->process && service->process->state() == QProcess::NotRunning) {
		service->stopping = false;
		service->restartAfterStop = false;
		service->restarts = 0;
		startProcess(service);
		return;
	}
	if (service->process && service->process->state() != QProcess::NotRunning) {
		if (service->process->state() == QProcess::Starting) {
			service->process->kill();
		} else {
			service->process->terminate();
		}
		service->stopTimer->start(std::max(service->stopTimeoutMs, 50));
	}
}

bool ServiceSupervisor::spawnService(const QString &name, const QVariantMap &config) {
	if (name.trimmed().isEmpty()) {
		setError(QStringLiteral("service name is required"));
		return false;
	}
	const QString program = config.value(QStringLiteral("program")).toString().trimmed();
	if (program.isEmpty()) {
		setError(QStringLiteral("service %1 has no program").arg(name));
		return false;
	}
	Service *service = find(name);
	if (service && service->process && service->process->state() != QProcess::NotRunning) {
		setError(QStringLiteral("service %1 is already running").arg(name));
		return false;
	}
	if (service && (service->state == QStringLiteral("starting") || service->state == QStringLiteral("running")
			|| service->state == QStringLiteral("unhealthy"))) {
		setError(QStringLiteral("service %1 is already running").arg(name));
		return false;
	}
	if (!service) {
		service = new Service();
		service->name = name;
		service->process = new QProcess();
		service->process->setProcessChannelMode(QProcess::MergedChannels);
		service->healthTimer = new QTimer();
		service->restartTimer = new QTimer();
		service->restartTimer->setSingleShot(true);
		service->stopTimer = new QTimer();
		service->stopTimer->setSingleShot(true);

		connect(service->process, &QProcess::started, this, [this, service]() {
			service->launched = true;
			if (service->healthUrl.isEmpty()) {
				setHealthy(service, true);
				setState(service, QStringLiteral("running"));
			} else {
				setState(service, QStringLiteral("starting"));
				if (service->healthTimer) {
					service->healthTimer->start(std::max(service->healthIntervalMs, 100));
				}
				probeHealth(service);
			}
		});
		connect(service->process, &QProcess::readyReadStandardOutput, this, [this, service]() {
			consumeOutput(service);
		});
		connect(service->process, &QProcess::readyReadStandardError, this, [this, service]() {
			consumeOutput(service);
		});
		connect(service->process, &QProcess::finished, this, [this, service](int exitCode, QProcess::ExitStatus status) {
			handleFinished(service, exitCode, static_cast<int>(status));
		});
		connect(service->process, &QProcess::errorOccurred, this, [this, service](QProcess::ProcessError error) {
			if (error == QProcess::FailedToStart) {
				if (service->healthTimer) service->healthTimer->stop();
				if (service->restartTimer) service->restartTimer->stop();
				if (service->stopTimer) service->stopTimer->stop();
				service->stopping = false;
				service->restartAfterStop = false;
				setHealthy(service, false);
				emitLog(service, QStringLiteral("failed to start %1: %2").arg(service->program, service->process->errorString()));
				setState(service, QStringLiteral("failed"));
			}
		});
		connect(service->healthTimer, &QTimer::timeout, this, [this, service]() {
			probeHealth(service);
		});
		connect(service->restartTimer, &QTimer::timeout, this, [this, service]() {
			if (!service->stopping) startProcess(service);
		});
		connect(service->stopTimer, &QTimer::timeout, this, [this, service]() {
			if (service->process && service->process->state() != QProcess::NotRunning) {
				emitLog(service, QStringLiteral("stop timed out; killing process"));
				service->process->kill();
			}
		});
		m_services.insert(name, service);
	} else {
		if (service->restartTimer) service->restartTimer->stop();
		if (service->healthTimer) service->healthTimer->stop();
		service->logs.clear();
	}
	service->program = program;
	service->args = stringListValue(config.value(QStringLiteral("args")));
	service->env = stringMapValue(config.value(QStringLiteral("env")));
	service->cwd = config.value(QStringLiteral("cwd")).toString();
	service->healthUrl = config.value(QStringLiteral("healthUrl")).toString().trimmed();
	service->healthIntervalMs = intValue(config, QStringLiteral("healthIntervalMs"), 2000);
	service->healthTimeoutMs = intValue(config, QStringLiteral("healthTimeoutMs"), 1500);
	service->restartDelayMs = intValue(config, QStringLiteral("restartDelayMs"), 500);
	service->maxRestartDelayMs = intValue(config, QStringLiteral("maxRestartDelayMs"), 10000);
	service->maxRestarts = intValue(config, QStringLiteral("maxRestarts"), 5);
	service->autoRestart = boolValue(config, QStringLiteral("autoRestart"), true);
	service->stopTimeoutMs = intValue(config, QStringLiteral("stopTimeoutMs"), 3000);
	service->restarts = 0;
	service->stopping = false;
	service->restartAfterStop = false;
	return startProcess(service);
}

bool ServiceSupervisor::stopService(const QString &name) {
	Service *service = find(name);
	if (!service) {
		setError(QStringLiteral("unknown service %1").arg(name));
		return false;
	}
	beginStop(service, false);
	return true;
}

bool ServiceSupervisor::restartService(const QString &name) {
	Service *service = find(name);
	if (!service) {
		setError(QStringLiteral("unknown service %1").arg(name));
		return false;
	}
	service->restarts = 0;
	beginStop(service, true);
	return true;
}

QString ServiceSupervisor::serviceState(const QString &name) const {
	Service *service = find(name);
	return service ? service->state : QString();
}

QVariantList ServiceSupervisor::services() const {
	QVariantList out;
	const QStringList names = m_services.keys();
	for (const QString &name : names) {
		Service *service = m_services.value(name);
		QVariantMap map;
		map.insert(QStringLiteral("name"), service->name);
		map.insert(QStringLiteral("state"), service->state);
		map.insert(QStringLiteral("healthy"), service->healthy);
		const bool running = service->process && service->process->state() != QProcess::NotRunning;
		map.insert(QStringLiteral("pid"), running ? QVariant::fromValue<qint64>(service->process->processId()) : QVariant::fromValue<qint64>(0));
		map.insert(QStringLiteral("restarts"), service->restarts);
		map.insert(QStringLiteral("program"), service->program);
		map.insert(QStringLiteral("args"), service->args);
		map.insert(QStringLiteral("healthUrl"), service->healthUrl);
		map.insert(QStringLiteral("autoRestart"), service->autoRestart);
		map.insert(QStringLiteral("maxRestarts"), service->maxRestarts);
		out.append(map);
	}
	return out;
}

QVariantList ServiceSupervisor::serviceLogs(const QString &name) const {
	QVariantList out;
	Service *service = find(name);
	if (!service) return out;
	for (const QString &line : service->logs) out.append(line);
	return out;
}

void ServiceSupervisor::stopAllServices() {
	const QStringList names = m_services.keys();
	for (const QString &name : names) {
		Service *service = m_services.value(name);
		if (!service) continue;
		if (service->restartTimer) service->restartTimer->stop();
		if (service->healthTimer) service->healthTimer->stop();
		if (service->process && service->process->state() != QProcess::NotRunning) {
			service->process->terminate();
			if (!service->process->waitForFinished(500)) {
				service->process->kill();
				service->process->waitForFinished(500);
			}
		}
		service->stopping = false;
		service->restartAfterStop = false;
		setHealthy(service, false);
		setState(service, QStringLiteral("stopped"));
	}
}
