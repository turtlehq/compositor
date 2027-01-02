#include "paths.h"

#include <QCoreApplication>
#include <QDir>
#include <QFileInfo>
#include <QStandardPaths>
#include <QStringList>

namespace {

QString envValue(const QVariantMap &overrides, const QString &name) {
	if (overrides.contains(name)) return overrides.value(name).toString().trimmed();
	return qEnvironmentVariable(name.toUtf8().constData()).trimmed();
}

QString firstNonEmpty(const QStringList &values) {
	for (const QString &v : values) {
		if (!v.isEmpty()) return v;
	}
	return {};
}

QString clean(const QString &path) {
	if (path.isEmpty()) return {};
	QString p = path;
	while (p.size() > 1 && (p.endsWith(QLatin1Char('/')) || p.endsWith(QLatin1Char('\\')))) {
		// Keep a Windows drive root like C:/ intact.
		if (p.size() == 3 && p.at(1) == QLatin1Char(':')) break;
		p.chop(1);
	}
	return QDir::cleanPath(p);
}

QString expandHome(const QString &raw, const QString &home) {
	QString p = raw.trimmed();
	if (p == QStringLiteral("~")) return home;
	if (p.startsWith(QStringLiteral("~/"))) return clean(home + p.mid(1));
	if (p.startsWith(QStringLiteral("~\\"))) return clean(home + QLatin1Char('/') + p.mid(2));
	return clean(p);
}

QString joinPath(const QString &base, const QString &leaf) {
	if (base.isEmpty()) return clean(leaf);
	if (leaf.isEmpty()) return clean(base);
	return clean(base + QLatin1Char('/') + leaf);
}

} // namespace

QString runtimePlatformName() {
#if defined(Q_OS_MACOS)
	return QStringLiteral("macos");
#elif defined(Q_OS_WIN)
	return QStringLiteral("windows");
#elif defined(Q_OS_LINUX)
	return QStringLiteral("linux");
#else
	return QStringLiteral("other");
#endif
}

QVariantMap resolveRuntimePaths(const QVariantMap &overrides) {
	const QString platform = runtimePlatformName();
	const QString homeRaw = firstNonEmpty({
		envValue(overrides, QStringLiteral("HOME")),
		envValue(overrides, QStringLiteral("USERPROFILE")),
		QDir::homePath(),
	});
	const QString home = clean(homeRaw);

	QString dataDir;
	QString configDir;
	QString stateDir;
	QString cacheDir;
	QString runtimeDir;
	QString logDir;
	QString hubDir;
	QString briefsDir;
	QString notesDir;

	const QString xdgConfig = firstNonEmpty({envValue(overrides, QStringLiteral("XDG_CONFIG_HOME")), joinPath(home, QStringLiteral(".config"))});
	const QString xdgData = firstNonEmpty({envValue(overrides, QStringLiteral("XDG_DATA_HOME")), joinPath(home, QStringLiteral(".local/share"))});
	const QString xdgState = firstNonEmpty({envValue(overrides, QStringLiteral("XDG_STATE_HOME")), joinPath(home, QStringLiteral(".local/state"))});
	const QString xdgCache = firstNonEmpty({envValue(overrides, QStringLiteral("XDG_CACHE_HOME")), joinPath(home, QStringLiteral(".cache"))});

	if (platform == QStringLiteral("macos")) {
		const QString appSupport = joinPath(home, QStringLiteral("Library/Application Support/TurtleOS"));
		dataDir = firstNonEmpty({envValue(overrides, QStringLiteral("TURTLE_DATA_DIR")), appSupport});
		configDir = firstNonEmpty({envValue(overrides, QStringLiteral("TODAY_CONFIG_DIR")), joinPath(appSupport, QStringLiteral("config"))});
		stateDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_STATE_DIR")),
			envValue(overrides, QStringLiteral("TURTLE_STATE_DIR")),
			joinPath(appSupport, QStringLiteral("state/today")),
		});
		cacheDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TURTLE_CACHE_DIR")),
			joinPath(home, QStringLiteral("Library/Caches/TurtleOS")),
		});
		runtimeDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TURTLE_RUNTIME_DIR")),
			joinPath(appSupport, QStringLiteral("run/turtle")),
		});
		logDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TURTLE_LOG_DIR")),
			joinPath(home, QStringLiteral("Library/Logs/TurtleOS")),
		});
		hubDir = firstNonEmpty({envValue(overrides, QStringLiteral("TRELLIS_HUB_DIR")), joinPath(dataDir, QStringLiteral("hub"))});
		briefsDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_BRIEFS_DIR")),
			joinPath(home, QStringLiteral("Documents/TurtleOS/briefs")),
		});
		notesDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_NOTES_DIR")),
			joinPath(home, QStringLiteral("Documents/TurtleOS/notes")),
		});
	} else if (platform == QStringLiteral("windows")) {
		const QString localAppData = firstNonEmpty({
			envValue(overrides, QStringLiteral("LOCALAPPDATA")),
			joinPath(home, QStringLiteral("AppData/Local")),
		});
		const QString roamingAppData = firstNonEmpty({
			envValue(overrides, QStringLiteral("APPDATA")),
			joinPath(home, QStringLiteral("AppData/Roaming")),
		});
		const QString appSupport = joinPath(localAppData, QStringLiteral("TurtleOS"));
		dataDir = firstNonEmpty({envValue(overrides, QStringLiteral("TURTLE_DATA_DIR")), appSupport});
		configDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_CONFIG_DIR")),
			joinPath(roamingAppData, QStringLiteral("TurtleOS/config")),
		});
		stateDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_STATE_DIR")),
			envValue(overrides, QStringLiteral("TURTLE_STATE_DIR")),
			joinPath(appSupport, QStringLiteral("state/today")),
		});
		cacheDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TURTLE_CACHE_DIR")),
			joinPath(appSupport, QStringLiteral("cache")),
		});
		runtimeDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TURTLE_RUNTIME_DIR")),
			joinPath(appSupport, QStringLiteral("run/turtle")),
		});
		logDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TURTLE_LOG_DIR")),
			joinPath(appSupport, QStringLiteral("logs")),
		});
		hubDir = firstNonEmpty({envValue(overrides, QStringLiteral("TRELLIS_HUB_DIR")), joinPath(appSupport, QStringLiteral("hub"))});
		briefsDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_BRIEFS_DIR")),
			joinPath(home, QStringLiteral("Documents/TurtleOS/briefs")),
		});
		notesDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_NOTES_DIR")),
			joinPath(home, QStringLiteral("Documents/TurtleOS/notes")),
		});
	} else {
		// Linux keeps the existing TurtleOS/Omarchy conventions (`~/library`
		// collections, XDG dirs, `$XDG_DATA_HOME/trellis/hub`).
		dataDir = firstNonEmpty({envValue(overrides, QStringLiteral("TURTLE_DATA_DIR")), joinPath(xdgData, QStringLiteral("trellis"))});
		configDir = firstNonEmpty({envValue(overrides, QStringLiteral("TODAY_CONFIG_DIR")), joinPath(xdgConfig, QStringLiteral("today"))});
		stateDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_STATE_DIR")),
			envValue(overrides, QStringLiteral("TURTLE_STATE_DIR")),
			joinPath(xdgState, QStringLiteral("today")),
		});
		cacheDir = firstNonEmpty({envValue(overrides, QStringLiteral("TURTLE_CACHE_DIR")), joinPath(xdgCache, QStringLiteral("turtle"))});
		const QString runtimeBase = firstNonEmpty({envValue(overrides, QStringLiteral("XDG_RUNTIME_DIR")), xdgState});
		runtimeDir = firstNonEmpty({envValue(overrides, QStringLiteral("TURTLE_RUNTIME_DIR")), joinPath(runtimeBase, QStringLiteral("turtle"))});
		logDir = firstNonEmpty({envValue(overrides, QStringLiteral("TURTLE_LOG_DIR")), joinPath(xdgState, QStringLiteral("turtle/log"))});
		hubDir = firstNonEmpty({envValue(overrides, QStringLiteral("TRELLIS_HUB_DIR")), joinPath(xdgData, QStringLiteral("trellis/hub"))});
		briefsDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_BRIEFS_DIR")),
			joinPath(home, QStringLiteral("library/briefs")),
		});
		notesDir = firstNonEmpty({
			envValue(overrides, QStringLiteral("TODAY_NOTES_DIR")),
			joinPath(home, QStringLiteral("library/notes")),
		});
	}

	const QString reposDir = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_REPOS_DIR")),
		joinPath(home, QStringLiteral("repos")),
	});
	const QString hubConfigFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_HUB_CONFIG_FILE")),
		joinPath(hubDir, QStringLiteral(".trellis-db.json")),
	});
	const QString sourcesFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TODAY_SOURCES_FILE")),
		joinPath(configDir, QStringLiteral("sources.jsonc")),
	});
	const QString promptFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TODAY_PROMPT_FILE")),
		joinPath(configDir, QStringLiteral("prompt.md")),
	});
	const QString clientConfigFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_CLIENT_CONFIG")),
		joinPath(configDir, QStringLiteral("client.json")),
	});
	const QString secretFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_KEYCHAIN_FILE")),
		joinPath(dataDir, QStringLiteral("secrets/keychain.json")),
	});
	const QString launchTokenFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_LAUNCH_TOKEN_FILE")),
		joinPath(runtimeDir, QStringLiteral("launch-token")),
	});
	const QString appDir = clean(QCoreApplication::applicationDirPath());
	const QString defaultBundle = platform == QStringLiteral("macos")
		? joinPath(appDir, QStringLiteral("../Resources/runtime"))
		: joinPath(appDir, QStringLiteral("runtime"));
	const QString runtimeBundleDir = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_RUNTIME_BUNDLE_DIR")),
		defaultBundle,
	});
	const QString runtimeManifestFile = firstNonEmpty({
		envValue(overrides, QStringLiteral("TURTLE_RUNTIME_MANIFEST")),
		joinPath(runtimeBundleDir, QStringLiteral("manifest.json")),
	});

	QVariantMap out;
	out.insert(QStringLiteral("available"), true);
	out.insert(QStringLiteral("platform"), platform);
	out.insert(QStringLiteral("home"), home);
	out.insert(QStringLiteral("dataDir"), clean(dataDir));
	out.insert(QStringLiteral("configDir"), clean(configDir));
	out.insert(QStringLiteral("stateDir"), clean(stateDir));
	out.insert(QStringLiteral("cacheDir"), clean(cacheDir));
	out.insert(QStringLiteral("runtimeDir"), clean(runtimeDir));
	out.insert(QStringLiteral("logDir"), clean(logDir));
	out.insert(QStringLiteral("hubDir"), clean(hubDir));
	out.insert(QStringLiteral("briefsDir"), clean(briefsDir));
	out.insert(QStringLiteral("notesDir"), clean(notesDir));
	out.insert(QStringLiteral("reposDir"), clean(reposDir));
	out.insert(QStringLiteral("sourcesFile"), clean(sourcesFile));
	out.insert(QStringLiteral("promptFile"), clean(promptFile));
	out.insert(QStringLiteral("clientConfigFile"), clean(clientConfigFile));
	out.insert(QStringLiteral("hubConfigFile"), clean(hubConfigFile));
	out.insert(QStringLiteral("secretFile"), clean(secretFile));
	out.insert(QStringLiteral("launchTokenFile"), clean(launchTokenFile));
	out.insert(QStringLiteral("appDir"), appDir);
	out.insert(QStringLiteral("runtimeBundleDir"), runtimeBundleDir);
	out.insert(QStringLiteral("runtimeManifestFile"), runtimeManifestFile);
	return out;
}
