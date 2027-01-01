# Liquid Glass for the Mac, as the QML module SvelteQml.Glass. `just glass` builds it.
cmake_minimum_required(VERSION 3.21)
project(sqglass LANGUAGES CXX OBJCXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_OBJCXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

find_package(Qt6 6.8 REQUIRED COMPONENTS Quick OPTIONAL_COMPONENTS QuickTest)
qt_standard_project_setup(REQUIRES 6.8)

qt_add_qml_module(sqglass
    URI SvelteQml.Glass
    VERSION 1.0
    PLUGIN_TARGET sqglass
    OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/../native/SvelteQml/Glass"
    SOURCES glass.h glass.mm
)
set_source_files_properties(glass.mm PROPERTIES COMPILE_FLAGS -fobjc-arc)
target_link_libraries(sqglass PRIVATE Qt6::Quick "-framework AppKit" "-framework QuartzCore")

if(TARGET Qt6::QuickTest)
    qt_add_executable(sqglass-test test.mm)
    set_source_files_properties(test.mm PROPERTIES COMPILE_FLAGS -fobjc-arc)
    target_link_libraries(sqglass-test PRIVATE Qt6::Quick Qt6::QuickTest "-framework AppKit")
endif()
