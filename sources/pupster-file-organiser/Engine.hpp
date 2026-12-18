#pragma once
#include <atomic>
#include <filesystem>
#include <functional>
#include <stdexcept>
#include <string>
#include <vector>
namespace pfo {
namespace fs=std::filesystem;
constexpr const char *version="0.1.2";
struct Cancelled:std::runtime_error { Cancelled():runtime_error("Stopped by you."){} };
using Progress=std::function<void(const std::string&)>;
struct Entry { fs::path source,target,keeper; std::string category,hash; uint64_t length=0; bool duplicate=false; };
struct Plan { fs::path source,destination; std::string session; std::vector<Entry> entries; std::vector<std::string> warnings; uint64_t bytes=0; };
struct Outcome { size_t moved=0,skipped=0; bool cancelled=false; fs::path journal; std::vector<std::string> errors; };
fs::path normal(const fs::path&);
bool inside(const fs::path&,const fs::path&);
std::string category(const fs::path&);
std::string hashFile(const fs::path&,std::atomic_bool&);
Plan scan(const fs::path&,const fs::path&,std::atomic_bool&,Progress);
Outcome apply(const Plan&,std::atomic_bool&,Progress);
Outcome undo(const fs::path&,std::atomic_bool&,Progress);
void exportCSV(const Plan&,const fs::path&);
int selfTest();
}
