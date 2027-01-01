# The pocket agent as a phone app. Built by `just android` and `just ios`.
cmake_minimum_required(VERSION 3.22)
project(PocketAgent LANGUAGES CXX)

find_package(Qt6 REQUIRED COMPONENTS Quick Svg)
qt_standard_project_setup()

qt_add_executable(pocketagent main.cpp)
target_link_libraries(pocketagent PRIVATE Qt6::Quick Qt6::Svg)

# Kept in the same layout as the repo, so main.qml finds dist/agent as usual.
get_filename_component(root ${CMAKE_CURRENT_SOURCE_DIR} DIRECTORY)
qt_add_resources(pocketagent app
    PREFIX /
    BASE ${root}
    FILES
        ${root}/examples/agent/main.qml
        ${root}/dist/agent/Host.qml
        ${root}/dist/agent/app.mjs)

set_target_properties(pocketagent PROPERTIES
    QT_ANDROID_PACKAGE_NAME dev.svelteqml.pocketagent
    QT_ANDROID_APP_NAME "Pocket agent")
if(ANDROID)
    # Android slides the whole window up for the keyboard unless told to shrink
    # it, which hides a chat that starts at the top. Qt has no setting for this,
    # so add it to Qt's own manifest.
    set(package ${CMAKE_CURRENT_BINARY_DIR}/package)
    file(READ ${QT6_INSTALL_PREFIX}/src/android/templates/AndroidManifest.xml manifest)
    string(REPLACE "<activity" "<activity android:windowSoftInputMode=\"adjustResize\"" resized "${manifest}")
    if(resized STREQUAL manifest)
        message(FATAL_ERROR "Qt's Android manifest has changed; the keyboard would hide the chat")
    endif()
    file(WRITE ${package}/AndroidManifest.xml "${resized}")
    set_target_properties(pocketagent PROPERTIES QT_ANDROID_PACKAGE_SOURCE_DIR ${package})

    # HTTPS. Qt uses OpenSSL on Android but doesn't ship it, so take KDAB's build,
    # pinned to one commit. This is OpenSSL 3.1.8, which has had no security fixes
    # since March 2025: fine for trying things out, not for an app you publish.
    set(openssl https://raw.githubusercontent.com/KDAB/android_openssl/b71f1470962019bd89534a2919f5925f93bc5779/ssl_3/arm64-v8a)
    set(libcrypto_sha256 1e6c12ae0c2dadfe9d178d7f80f0ab248a1877a234066098bf5594e5205e5740)
    set(libssl_sha256 01d2bd0baac626efd3309f35f99c4b826dd9b885a7e4d14d5b12b3603d3a407f)
    if(NOT ANDROID_ABI STREQUAL "arm64-v8a")
        message(FATAL_ERROR "The OpenSSL files here are for arm64-v8a, not ${ANDROID_ABI}")
    endif()
    foreach(lib libcrypto libssl)
        set(file ${CMAKE_CURRENT_BINARY_DIR}/openssl/${lib}_3.so)
        file(DOWNLOAD ${openssl}/${lib}_3.so ${file} EXPECTED_HASH SHA256=${${lib}_sha256} TLS_VERIFY ON)
        set_property(TARGET pocketagent APPEND PROPERTY QT_ANDROID_EXTRA_LIBS ${file})
    endforeach()
endif()
if(IOS)
    set_target_properties(pocketagent PROPERTIES
        MACOSX_BUNDLE_BUNDLE_NAME "Pocket agent"
        MACOSX_BUNDLE_GUI_IDENTIFIER ${IOS_BUNDLE_ID}
        XCODE_ATTRIBUTE_PRODUCT_BUNDLE_IDENTIFIER ${IOS_BUNDLE_ID}
        XCODE_ATTRIBUTE_TARGETED_DEVICE_FAMILY 1)
endif()

qt_finalize_executable(pocketagent)
