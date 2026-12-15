// The size Windows measures on the command line built from the arguments, with quotes and backslashes escaped
// as libuv (Node) does at spawn: quotes become \", backslashes before quotes double, and an argument with a space, tab or quote goes between quotes. Pure function.

function sizeOfArgument(argument) {
  if (argument === "") return 2;
  if (!/[ \t"]/.test(argument)) return argument.length;
  let size = 2; // the surrounding quotes
  let backslashes = 0;
  for (const character of argument) {
    if (character === "\\") {
      backslashes += 1;
    } else if (character === '"') {
      size += backslashes * 2 + 2; // doubled backslashes, plus \"
      backslashes = 0;
    } else {
      size += backslashes + 1;
      backslashes = 0;
    }
  }
  return size + backslashes * 2; // trailing backslashes double, so they do not escape the closing quote
}

/** @param {string[]} args without the command name @returns {number} counting one space before each argument */
export function commandLineSize(args) {
  return args.reduce((sum, argument) => sum + 1 + sizeOfArgument(argument), 0);
}
