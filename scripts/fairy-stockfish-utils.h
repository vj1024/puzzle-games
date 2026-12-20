// puzzle-games 补丁：取代 ASYNCIFY + 自定义 worker 消息，适配 Emscripten 4.x。
// JS 侧用 ccall('fsf_input', ...) 送入一行 UCI 命令；UCI 主循环（PROXY_TO_PTHREAD 的 pthread）阻塞读取。
#pragma once
#include <emscripten.h>
#include <condition_variable>
#include <deque>
#include <mutex>
#include <string>

namespace fsf_io {
inline std::mutex lock;
inline std::condition_variable ready;
inline std::deque<std::string> lines;
}

extern "C" EMSCRIPTEN_KEEPALIVE inline void fsf_input(const char* line) {
  {
    std::lock_guard<std::mutex> guard(fsf_io::lock);
    fsf_io::lines.emplace_back(line);
  }
  fsf_io::ready.notify_one();
}

inline void emscripten_utils_getline(std::string& result) {
  std::unique_lock<std::mutex> guard(fsf_io::lock);
  fsf_io::ready.wait(guard, [] { return !fsf_io::lines.empty(); });
  result = std::move(fsf_io::lines.front());
  fsf_io::lines.pop_front();
}
