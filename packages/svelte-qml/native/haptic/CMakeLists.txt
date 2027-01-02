# Trackpad ticks through `turtle-haptic` on Linux, NSHapticFeedbackManager on
# macOS, plus the Mac ForceTouch pressure item. `just haptic` builds it into
# dist/native/SvelteQml/Haptic (on QML_IMPORT_PATH).
cmake_minimum_required(VERSION 3.21)
project(sqhaptic LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(SQHAPTIC_SOURCES haptic.h haptic.cpp forcetouch.h forcetouch.cpp)
if(APPLE)
    enable_language(OBJCXX)
    set(CMAKE_OBJCXX_STANDARD 20)
    set(CMAKE_OBJCXX_STANDARD_REQUIRED ON)
    list(APPEND SQHAPTIC_SOURCES haptic.mm forcetouch.mm)
endif()

find_package(Qt6 6.8 REQUIRED COMPONENTS Core Qml Quick)
qt_standard_project_setup(REQUIRES 6.8)

qt_add_qml_module(sqhaptic
    URI SvelteQml.Haptic
    VERSION 1.0
    PLUGIN_TARGET sqhaptic
    OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/../native/SvelteQml/Haptic"
    SOURCES ${SQHAPTIC_SOURCES}
)
if(APPLE)
    set_source_files_properties(haptic.mm forcetouch.mm PROPERTIES COMPILE_FLAGS -fobjc-arc)
    target_link_libraries(sqhaptic PRIVATE Qt6::Core Qt6::Qml Qt6::Quick "-framework AppKit")
else()
    target_link_libraries(sqhaptic PRIVATE Qt6::Core Qt6::Qml Qt6::Quick)
endif()
