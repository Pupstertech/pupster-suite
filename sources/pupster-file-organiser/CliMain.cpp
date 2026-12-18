#include "Engine.hpp"
#include <atomic>
#include <iostream>
#include <string>

int main(int argc, char **argv) {
    try {
        std::atomic_bool stop{false};
        auto log = [](const std::string &msg) { std::cout << msg << std::endl; };
        if (argc >= 2 && std::string(argv[1]) == "--self-test") {
            return pfo::selfTest();
        }
        if (argc >= 2 && std::string(argv[1]) == "--version") {
            std::cout << "Pupster File Organiser " << pfo::version << std::endl;
            return 0;
        }
        if (argc >= 4 && std::string(argv[1]) == "scan") {
            auto plan = pfo::scan(argv[2], argv[3], stop, log);
            std::cout << "PLAN files=" << plan.entries.size() << " bytes=" << plan.bytes
                      << " warnings=" << plan.warnings.size() << std::endl;
            return 0;
        }
        if (argc >= 4 && std::string(argv[1]) == "apply") {
            auto plan = pfo::scan(argv[2], argv[3], stop, log);
            auto out = pfo::apply(plan, stop, log);
            std::cout << "APPLIED moved=" << out.moved << " skipped=" << out.skipped
                      << " errors=" << out.errors.size() << std::endl;
            return out.errors.empty() ? 0 : 1;
        }
        if (argc >= 3 && std::string(argv[1]) == "undo") {
            auto out = pfo::undo(argv[2], stop, log);
            std::cout << "UNDONE moved=" << out.moved << " skipped=" << out.skipped
                      << " errors=" << out.errors.size() << std::endl;
            return out.errors.empty() ? 0 : 1;
        }
        if (argc >= 5 && std::string(argv[1]) == "csv") {
            auto plan = pfo::scan(argv[2], argv[3], stop, log);
            pfo::exportCSV(plan, argv[4]);
            std::cout << "CSV exported: " << argv[4] << std::endl;
            return 0;
        }
        std::cout << "Pupster File Organiser " << pfo::version << "\n"
                  << "Usage:\n"
                  << "  pfo-engine scan <source> <destination>\n"
                  << "  pfo-engine apply <source> <destination>\n"
                  << "  pfo-engine undo <destination>\n"
                  << "  pfo-engine csv <source> <destination> <out.csv>\n"
                  << "  pfo-engine --self-test\n";
        return 0;
    } catch (const std::exception &e) {
        std::cerr << "Error: " << e.what() << std::endl;
        return 1;
    }
}
