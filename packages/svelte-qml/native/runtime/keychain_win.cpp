#include <QByteArray>
#include <QString>
#include <windows.h>
#include <wincred.h>

namespace {

QString targetName(const QString &service, const QString &name) {
	return QStringLiteral("TurtleOS:") + service + QLatin1Char('/') + name;
}

std::wstring toWide(const QString &value) {
	return value.toStdWString();
}

} // namespace

bool winKeychainRead(const QString &service, const QString &name, QString &out) {
	const std::wstring target = toWide(targetName(service, name));
	PCREDENTIALW cred = nullptr;
	if (!CredReadW(target.c_str(), CRED_TYPE_GENERIC, 0, &cred) || !cred) return false;
	const QByteArray bytes(reinterpret_cast<const char *>(cred->CredentialBlob), static_cast<int>(cred->CredentialBlobSize));
	out = QString::fromUtf8(bytes);
	CredFree(cred);
	return true;
}

bool winKeychainWrite(const QString &service, const QString &name, const QString &value) {
	const std::wstring target = toWide(targetName(service, name));
	const std::wstring user = toWide(service);
	QByteArray payload = value.toUtf8();
	CREDENTIALW cred {};
	cred.Type = CRED_TYPE_GENERIC;
	cred.TargetName = const_cast<LPWSTR>(target.c_str());
	cred.Comment = const_cast<LPWSTR>(L"TurtleOS secret");
	cred.CredentialBlobSize = static_cast<DWORD>(payload.size());
	cred.CredentialBlob = reinterpret_cast<LPBYTE>(payload.data());
	cred.Persist = CRED_PERSIST_LOCAL_MACHINE;
	cred.UserName = const_cast<LPWSTR>(user.c_str());
	const BOOL ok = CredWriteW(&cred, 0);
	return ok == TRUE;
}

bool winKeychainRemove(const QString &service, const QString &name) {
	const std::wstring target = toWide(targetName(service, name));
	if (CredDeleteW(target.c_str(), CRED_TYPE_GENERIC, 0)) return true;
	return GetLastError() == ERROR_NOT_FOUND;
}
