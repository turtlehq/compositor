#pragma once
#include <QString>

// Secret storage adapter: Linux libsecret via `secret-tool`, macOS Keychain
// (Security.framework), Windows Credential Manager (wincred), with an
// owner-only (0600) JSON file fallback for dev/headless and
// TURTLE_KEYCHAIN_BACKEND=file. Values are returned as-is; empty means absent.
class Keychain {
public:
	enum class Backend { File, Libsecret, Macos, Windows };

	explicit Keychain(QString fallbackFile);

	QString backendName() const;
	bool available() const;
	QString read(const QString &service, const QString &name) const;
	bool write(const QString &service, const QString &name, const QString &value);
	bool remove(const QString &service, const QString &name);

private:
	bool fileRead(const QString &service, const QString &name, QString *value) const;
	bool fileWrite(const QString &service, const QString &name, const QString &value);
	bool fileRemove(const QString &service, const QString &name);
	QString filePath() const;

	Backend m_backend = Backend::File;
	QString m_fallbackFile;
};
