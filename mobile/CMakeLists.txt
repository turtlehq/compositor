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
endif()
if(IOS)
    set_target_properties(pocketagent PROPERTIES
        MACOSX_BUNDLE_BUNDLE_NAME "Pocket agent"
        MACOSX_BUNDLE_GUI_IDENTIFIER ${IOS_BUNDLE_ID}
        XCODE_ATTRIBUTE_PRODUCT_BUNDLE_IDENTIFIER ${IOS_BUNDLE_ID}
        XCODE_ATTRIBUTE_TARGETED_DEVICE_FAMILY 1)
endif()

qt_finalize_executable(pocketagent)
