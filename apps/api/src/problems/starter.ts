import type { LanguageId } from '@pairprep/shared';
import type { ProblemDefinition, ValueType } from './types';

const TS_TYPES: Record<ValueType, string> = {
  int: 'number',
  'int[]': 'number[]',
  'int[][]': 'number[][]',
  bool: 'boolean',
  string: 'string',
  'string[]': 'string[]',
};

const PY_TYPES: Record<ValueType, string> = {
  int: 'int',
  'int[]': 'list[int]',
  'int[][]': 'list[list[int]]',
  bool: 'bool',
  string: 'str',
  'string[]': 'list[str]',
};

const IO_NOTE = "Reads the input and prints your answer. You don't need to change this.";

function snakeCase(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

function javascript(p: ProblemDefinition): string {
  const params = p.params.map((x) => x.name).join(', ');
  const docs = p.params.map((x) => ` * @param {${TS_TYPES[x.type]}} ${x.name}`).join('\n');
  return `/**
${docs}
 * @returns {${TS_TYPES[p.returns]}}
 */
function ${p.functionName}(${params}) {
  // Write your solution here
}

// ${IO_NOTE}
const args = require('fs')
  .readFileSync(0, 'utf8')
  .split('\\n')
  .filter((line) => line.trim() !== '')
  .map((line) => JSON.parse(line));
console.log(JSON.stringify(${p.functionName}(...args)));
`;
}

function typescript(p: ProblemDefinition): string {
  const params = p.params.map((x) => `${x.name}: ${TS_TYPES[x.type]}`).join(', ');
  return `function ${p.functionName}(${params}): ${TS_TYPES[p.returns]} {
  // Write your solution here
}

// ${IO_NOTE}
declare const require: (module: string) => { readFileSync(fd: number, encoding: string): string };
const args = require('fs')
  .readFileSync(0, 'utf8')
  .split('\\n')
  .filter((line) => line.trim() !== '')
  .map((line) => JSON.parse(line));
console.log(JSON.stringify((${p.functionName} as (...a: unknown[]) => unknown)(...args)));
`;
}

function python(p: ProblemDefinition): string {
  const name = snakeCase(p.functionName);
  const params = p.params.map((x) => `${x.name}: ${PY_TYPES[x.type]}`).join(', ');
  return `import json
import sys


def ${name}(${params}) -> ${PY_TYPES[p.returns]}:
    # Write your solution here
    pass


# ${IO_NOTE}
args = [json.loads(line) for line in sys.stdin if line.strip()]
print(json.dumps(${name}(*args)))
`;
}

const JAVA_TYPES: Record<ValueType, string> = {
  int: 'int',
  'int[]': 'int[]',
  'int[][]': 'int[][]',
  bool: 'boolean',
  string: 'String',
  'string[]': 'String[]',
};

const JAVA_DEFAULTS: Record<ValueType, string> = {
  int: '0',
  'int[]': 'new int[0]',
  'int[][]': 'new int[0][0]',
  bool: 'false',
  string: '""',
  'string[]': 'new String[0]',
};

const JAVA_PARSERS: Record<ValueType, string> = {
  int: 'Json.parseInt',
  'int[]': 'Json.parseIntArray',
  'int[][]': 'Json.parseInt2D',
  bool: 'Json.parseBool',
  string: 'Json.parseString',
  'string[]': 'Json.parseStringArray',
};

const CPP_TYPES: Record<ValueType, string> = {
  int: 'int',
  'int[]': 'vector<int>',
  'int[][]': 'vector<vector<int>>',
  bool: 'bool',
  string: 'string',
  'string[]': 'vector<string>',
};

const CPP_DEFAULTS: Record<ValueType, string> = {
  int: '0',
  'int[]': '{}',
  'int[][]': '{}',
  bool: 'false',
  string: '""',
  'string[]': '{}',
};

const CPP_PARSERS: Record<ValueType, string> = {
  int: 'pairprep_io::parse_int',
  'int[]': 'pairprep_io::parse_int_vec',
  'int[][]': 'pairprep_io::parse_int_mat',
  bool: 'pairprep_io::parse_bool',
  string: 'pairprep_io::parse_string',
  'string[]': 'pairprep_io::parse_string_vec',
};

const GO_TYPES: Record<ValueType, string> = {
  int: 'int',
  'int[]': '[]int',
  'int[][]': '[][]int',
  bool: 'bool',
  string: 'string',
  'string[]': '[]string',
};

const GO_DEFAULTS: Record<ValueType, string> = {
  int: '0',
  'int[]': '[]int{}',
  'int[][]': '[][]int{}',
  bool: 'false',
  string: '""',
  'string[]': '[]string{}',
};

function java(p: ProblemDefinition): string {
  const params = p.params.map((x) => `${JAVA_TYPES[x.type]} ${x.name}`).join(', ');
  const parseLines = p.params
    .map(
      (x, i) =>
        `        ${JAVA_TYPES[x.type]} ${x.name} = ${JAVA_PARSERS[x.type]}(lines.get(${i}));`,
    )
    .join('\n');
  const argNames = p.params.map((x) => x.name).join(', ');
  return `import java.io.*;
import java.util.*;

public class Main {
    static ${JAVA_TYPES[p.returns]} ${p.functionName}(${params}) {
        // Write your solution here
        return ${JAVA_DEFAULTS[p.returns]};
    }

    // ${IO_NOTE}
    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        List<String> lines = new ArrayList<>();
        for (String line; (line = in.readLine()) != null; ) {
            if (!line.trim().isEmpty()) lines.add(line.trim());
        }
${parseLines}
        System.out.println(Json.format(${p.functionName}(${argNames})));
    }

    static final class Json {
        private final String s;
        private int i;
        Json(String s) { this.s = s; }
        private void ws() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
        private int nextInt() {
            ws();
            int start = i;
            if (i < s.length() && s.charAt(i) == '-') i++;
            while (i < s.length() && Character.isDigit(s.charAt(i))) i++;
            return Integer.parseInt(s.substring(start, i));
        }
        private String nextString() {
            ws();
            if (s.charAt(i++) != '"') throw new IllegalArgumentException("Expected string");
            StringBuilder sb = new StringBuilder();
            while (i < s.length()) {
                char c = s.charAt(i++);
                if (c == '"') return sb.toString();
                if (c == '\\\\') {
                    char e = s.charAt(i++);
                    if (e == 'n') sb.append('\\n');
                    else if (e == 'r') sb.append('\\r');
                    else if (e == 't') sb.append('\\t');
                    else if (e == 'u') { sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; }
                    else sb.append(e);
                } else sb.append(c);
            }
            return sb.toString();
        }
        private int[] nextIntArray() {
            ws(); i++; ws();
            List<Integer> list = new ArrayList<>();
            if (s.charAt(i) != ']') {
                while (true) {
                    list.add(nextInt());
                    ws();
                    if (s.charAt(i) == ',') { i++; continue; }
                    break;
                }
            }
            i++;
            int[] out = new int[list.size()];
            for (int k = 0; k < out.length; k++) out[k] = list.get(k);
            return out;
        }
        private int[][] nextInt2D() {
            ws(); i++; ws();
            List<int[]> rows = new ArrayList<>();
            if (s.charAt(i) != ']') {
                while (true) {
                    rows.add(nextIntArray());
                    ws();
                    if (s.charAt(i) == ',') { i++; continue; }
                    break;
                }
            }
            i++;
            return rows.toArray(new int[0][]);
        }
        private String[] nextStringArray() {
            ws(); i++; ws();
            List<String> list = new ArrayList<>();
            if (s.charAt(i) != ']') {
                while (true) {
                    list.add(nextString());
                    ws();
                    if (s.charAt(i) == ',') { i++; continue; }
                    break;
                }
            }
            i++;
            return list.toArray(new String[0]);
        }
        static int parseInt(String s) { return new Json(s).nextInt(); }
        static boolean parseBool(String s) { return Boolean.parseBoolean(s.trim()); }
        static String parseString(String s) { return new Json(s).nextString(); }
        static int[] parseIntArray(String s) { return new Json(s).nextIntArray(); }
        static int[][] parseInt2D(String s) { return new Json(s).nextInt2D(); }
        static String[] parseStringArray(String s) { return new Json(s).nextStringArray(); }
        static String format(int v) { return Integer.toString(v); }
        static String format(boolean v) { return Boolean.toString(v); }
        static String format(String v) {
            StringBuilder sb = new StringBuilder().append('"');
            for (int k = 0; k < v.length(); k++) {
                char c = v.charAt(k);
                if (c == '"' || c == '\\\\') sb.append('\\\\').append(c);
                else if (c == '\\n') sb.append("\\\\n");
                else if (c == '\\r') sb.append("\\\\r");
                else if (c == '\\t') sb.append("\\\\t");
                else sb.append(c);
            }
            return sb.append('"').toString();
        }
        static String format(int[] a) {
            StringBuilder sb = new StringBuilder("[");
            for (int k = 0; k < a.length; k++) { if (k > 0) sb.append(','); sb.append(a[k]); }
            return sb.append(']').toString();
        }
        static String format(int[][] a) {
            StringBuilder sb = new StringBuilder("[");
            for (int k = 0; k < a.length; k++) { if (k > 0) sb.append(','); sb.append(format(a[k])); }
            return sb.append(']').toString();
        }
        static String format(String[] a) {
            StringBuilder sb = new StringBuilder("[");
            for (int k = 0; k < a.length; k++) { if (k > 0) sb.append(','); sb.append(format(a[k])); }
            return sb.append(']').toString();
        }
    }
}
`;
}

function cpp(p: ProblemDefinition): string {
  const params = p.params.map((x) => `${CPP_TYPES[x.type]} ${x.name}`).join(', ');
  const parseLines = p.params
    .map((x, i) => `    auto ${x.name} = ${CPP_PARSERS[x.type]}(lines[${i}]);`)
    .join('\n');
  const argNames = p.params.map((x) => x.name).join(', ');
  return `#include <bits/stdc++.h>
using namespace std;

${CPP_TYPES[p.returns]} ${p.functionName}(${params}) {
    // Write your solution here
    return ${CPP_DEFAULTS[p.returns]};
}

// ${IO_NOTE}
namespace pairprep_io {
struct Reader {
    const string& s;
    size_t i = 0;
    void ws() { while (i < s.size() && isspace(static_cast<unsigned char>(s[i]))) ++i; }
    int read_int() {
        ws();
        bool neg = false;
        if (i < s.size() && s[i] == '-') { neg = true; ++i; }
        long long v = 0;
        while (i < s.size() && isdigit(static_cast<unsigned char>(s[i]))) v = v * 10 + (s[i++] - '0');
        return static_cast<int>(neg ? -v : v);
    }
    string read_string() {
        ws(); ++i;
        string out;
        while (i < s.size()) {
            char c = s[i++];
            if (c == '"') return out;
            if (c == '\\\\') {
                char e = s[i++];
                if (e == 'n') out.push_back('\\n');
                else if (e == 'r') out.push_back('\\r');
                else if (e == 't') out.push_back('\\t');
                else out.push_back(e);
            } else out.push_back(c);
        }
        return out;
    }
    vector<int> read_int_vec() {
        ws(); ++i; ws();
        vector<int> out;
        if (i < s.size() && s[i] != ']') {
            while (true) {
                out.push_back(read_int());
                ws();
                if (i < s.size() && s[i] == ',') { ++i; continue; }
                break;
            }
        }
        if (i < s.size()) ++i;
        return out;
    }
    vector<vector<int>> read_int_mat() {
        ws(); ++i; ws();
        vector<vector<int>> out;
        if (i < s.size() && s[i] != ']') {
            while (true) {
                out.push_back(read_int_vec());
                ws();
                if (i < s.size() && s[i] == ',') { ++i; continue; }
                break;
            }
        }
        if (i < s.size()) ++i;
        return out;
    }
    vector<string> read_string_vec() {
        ws(); ++i; ws();
        vector<string> out;
        if (i < s.size() && s[i] != ']') {
            while (true) {
                out.push_back(read_string());
                ws();
                if (i < s.size() && s[i] == ',') { ++i; continue; }
                break;
            }
        }
        if (i < s.size()) ++i;
        return out;
    }
};
inline int parse_int(const string& s) { Reader r{s}; return r.read_int(); }
inline bool parse_bool(const string& s) { return s.find("true") != string::npos; }
inline string parse_string(const string& s) { Reader r{s}; return r.read_string(); }
inline vector<int> parse_int_vec(const string& s) { Reader r{s}; return r.read_int_vec(); }
inline vector<vector<int>> parse_int_mat(const string& s) { Reader r{s}; return r.read_int_mat(); }
inline vector<string> parse_string_vec(const string& s) { Reader r{s}; return r.read_string_vec(); }
inline void write_json(ostream& os, int v) { os << v; }
inline void write_json(ostream& os, bool v) { os << (v ? "true" : "false"); }
inline void write_json(ostream& os, const string& v) {
    os << '"';
    for (char c : v) {
        if (c == '"' || c == '\\\\') os << '\\\\' << c;
        else if (c == '\\n') os << "\\\\n";
        else if (c == '\\r') os << "\\\\r";
        else if (c == '\\t') os << "\\\\t";
        else os << c;
    }
    os << '"';
}
template <typename T>
void write_json(ostream& os, const vector<T>& a) {
    os << '[';
    for (size_t k = 0; k < a.size(); ++k) { if (k) os << ','; write_json(os, a[k]); }
    os << ']';
}
} // namespace pairprep_io

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    vector<string> lines;
    for (string line; getline(cin, line);) {
        if (line.find_first_not_of(" \\t\\r\\n") != string::npos) lines.push_back(line);
    }
${parseLines}
    pairprep_io::write_json(cout, ${p.functionName}(${argNames}));
    cout << '\\n';
    return 0;
}
`;
}

function go(p: ProblemDefinition): string {
  const params = p.params.map((x) => `${x.name} ${GO_TYPES[x.type]}`).join(', ');
  const parseLines = p.params
    .map(
      (x, i) =>
        `\tvar ${x.name} ${GO_TYPES[x.type]}\n\t_ = json.Unmarshal([]byte(lines[${i}]), &${x.name})`,
    )
    .join('\n');
  const argNames = p.params.map((x) => x.name).join(', ');
  const isSliceReturn =
    p.returns === 'int[]' || p.returns === 'int[][]' || p.returns === 'string[]';
  const nilGuard = isSliceReturn
    ? `\tif res == nil {\n\t\tres = ${GO_DEFAULTS[p.returns]}\n\t}\n`
    : '';
  return `package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"strings"
)

func ${p.functionName}(${params}) ${GO_TYPES[p.returns]} {
	// Write your solution here
	return ${GO_DEFAULTS[p.returns]}
}

// ${IO_NOTE}
func main() {
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 1<<20), 1<<24)
	var lines []string
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line != "" {
			lines = append(lines, line)
		}
	}
${parseLines}
	res := ${p.functionName}(${argNames})
${nilGuard}	out, _ := json.Marshal(res)
	fmt.Println(string(out))
}
`;
}

/** Starter code for every language, each wrapping a typed solution function with JSON-line I/O. */
export function starterCode(p: ProblemDefinition): Record<LanguageId, string> {
  return {
    javascript: javascript(p),
    typescript: typescript(p),
    python: python(p),
    java: java(p),
    cpp: cpp(p),
    go: go(p),
  };
}
