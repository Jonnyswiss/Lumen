// Startet Node.js (nodejs-mobile) im App-Prozess und leitet die Ausgabe ins Android-Protokoll.
#include <jni.h>
#include <string>
#include <vector>
#include <cstring>
#include <cstdlib>
#include <pthread.h>
#include <unistd.h>
#include <android/log.h>
#include "node.h"

static int pipe_out[2];
static pthread_t thread_out;

static void* lese_ausgabe(void*) {
    char buf[4096];
    ssize_t n;
    while ((n = read(pipe_out[0], buf, sizeof buf - 1)) > 0) {
        if (buf[n - 1] == '\n') --n;
        buf[n] = 0;
        __android_log_write(ANDROID_LOG_INFO, "LumenNode", buf);
    }
    return nullptr;
}

extern "C" JNIEXPORT jint JNICALL
Java_ch_jonnyswiss_lumen_NodeRunner_startNode(JNIEnv* env, jclass, jobjectArray arguments) {
    setvbuf(stdout, nullptr, _IONBF, 0);
    setvbuf(stderr, nullptr, _IONBF, 0);
    if (pipe(pipe_out) == 0) {
        dup2(pipe_out[1], STDOUT_FILENO);
        dup2(pipe_out[1], STDERR_FILENO);
        pthread_create(&thread_out, nullptr, lese_ausgabe, nullptr);
        pthread_detach(thread_out);
    }
    jsize count = env->GetArrayLength(arguments);
    std::vector<std::string> args;
    size_t size = 0;
    for (jsize i = 0; i < count; i++) {
        auto js = (jstring) env->GetObjectArrayElement(arguments, i);
        const char* c = env->GetStringUTFChars(js, nullptr);
        args.emplace_back(c);
        size += strlen(c) + 1;
        env->ReleaseStringUTFChars(js, c);
        env->DeleteLocalRef(js);
    }
    // Node verlangt die Argumente in einem zusammenhängenden Speicherblock
    char* block = (char*) calloc(size, 1);
    std::vector<char*> argv;
    char* p = block;
    for (auto& a : args) {
        memcpy(p, a.c_str(), a.size());
        argv.push_back(p);
        p += a.size() + 1;
    }
    return node::Start((int) argv.size(), argv.data());
}
