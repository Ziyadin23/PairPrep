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

function inputDescription(p: ProblemDefinition): string {
  return p.params.map((x, i) => `line ${i + 1}: ${x.name} (${x.type})`).join(', ');
}

function java(p: ProblemDefinition): string {
  return `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        // Input, one JSON value per line: ${inputDescription(p)}.
        // Print the answer as JSON on one line.
        List<String> lines = new ArrayList<>();
        for (String line; (line = in.readLine()) != null; ) lines.add(line);

    }
}
`;
}

function cpp(p: ProblemDefinition): string {
  return `#include <bits/stdc++.h>
using namespace std;

int main() {
    // Input, one JSON value per line: ${inputDescription(p)}.
    // Print the answer as JSON on one line.
    vector<string> lines;
    for (string line; getline(cin, line);) lines.push_back(line);

    return 0;
}
`;
}

function go(p: ProblemDefinition): string {
  return `package main

import (
	"bufio"
	"os"
)

func main() {
	// Input, one JSON value per line: ${inputDescription(p)}.
	// Parse each line with encoding/json and print the answer as JSON on one line.
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 1<<20), 1<<24)
	var lines []string
	for scanner.Scan() {
		lines = append(lines, scanner.Text())
	}
	_ = lines
}
`;
}

/** Starter code for every language. JS, TS and Python wrap the solution function with I/O. */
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
