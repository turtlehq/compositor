#include <QByteArray>
#include <QString>
#include <Security/Security.h>

// Native macOS Keychain (Generic Password) helper. No external `security` CLI
// and no argv exposure: values go straight into Security.framework.
namespace {

CFMutableDictionaryRef baseQuery(const QString &service, const QString &name) {
	const QByteArray svc = service.toUtf8();
	const QByteArray acct = name.toUtf8();
	CFMutableDictionaryRef q = CFDictionaryCreateMutable(
		kCFAllocatorDefault, 0, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
	CFDataRef svcData = CFDataCreate(kCFAllocatorDefault, reinterpret_cast<const UInt8 *>(svc.constData()), svc.size());
	CFDataRef acctData = CFDataCreate(kCFAllocatorDefault, reinterpret_cast<const UInt8 *>(acct.constData()), acct.size());
	CFDictionarySetValue(q, kSecClass, kSecClassGenericPassword);
	CFDictionarySetValue(q, kSecAttrService, svcData);
	CFDictionarySetValue(q, kSecAttrAccount, acctData);
	CFRelease(svcData);
	CFRelease(acctData);
	return q;
}

} // namespace

bool macKeychainRead(const QString &service, const QString &name, QString &out) {
	CFMutableDictionaryRef q = baseQuery(service, name);
	CFDictionarySetValue(q, kSecReturnData, kCFBooleanTrue);
	CFDictionarySetValue(q, kSecMatchLimit, kSecMatchLimitOne);
	CFTypeRef result = nullptr;
	const OSStatus status = SecItemCopyMatching(q, &result);
	CFRelease(q);
	if (status != errSecSuccess || !result) return false;
	const CFDataRef data = static_cast<CFDataRef>(result);
	const QByteArray bytes(reinterpret_cast<const char *>(CFDataGetBytePtr(data)), static_cast<int>(CFDataGetLength(data)));
	out = QString::fromUtf8(bytes);
	CFRelease(result);
	return true;
}

bool macKeychainWrite(const QString &service, const QString &name, const QString &value) {
	const QByteArray payload = value.toUtf8();
	CFDataRef data = CFDataCreate(kCFAllocatorDefault, reinterpret_cast<const UInt8 *>(payload.constData()), payload.size());

	CFMutableDictionaryRef query = baseQuery(service, name);
	CFMutableDictionaryRef update = CFDictionaryCreateMutable(
		kCFAllocatorDefault, 0, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
	CFDictionarySetValue(update, kSecValueData, data);
	OSStatus status = SecItemUpdate(query, update);
	CFRelease(update);

	if (status == errSecItemNotFound) {
		CFDictionarySetValue(query, kSecValueData, data);
		CFDictionarySetValue(query, kSecAttrAccessible, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly);
		status = SecItemAdd(query, nullptr);
	}
	CFRelease(query);
	CFRelease(data);
	return status == errSecSuccess;
}

bool macKeychainRemove(const QString &service, const QString &name) {
	CFMutableDictionaryRef q = baseQuery(service, name);
	const OSStatus status = SecItemDelete(q);
	CFRelease(q);
	return status == errSecSuccess || status == errSecItemNotFound;
}
