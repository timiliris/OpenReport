/** Terminal color names for Ink/chalk */
export function getGradeTerminalColor(grade: string): string {
  switch (grade) {
    case "A+":
    case "A":
      return "green";
    case "B+":
    case "B":
    case "B-":
      return "cyan";
    case "C+":
    case "C":
      return "yellow";
    case "D":
      return "red";
    case "F":
      return "redBright";
    default:
      return "white";
  }
}

/** Hex color codes for HTML reports */
export function getGradeHexColor(grade: string): string {
  switch (grade) {
    case "A+":
    case "A":
      return "#00ff88";
    case "B+":
    case "B":
    case "B-":
      return "#22d3ee";
    case "C+":
    case "C":
      return "#fbbf24";
    case "D":
      return "#ff6b6b";
    case "F":
      return "#ff3366";
    default:
      return "#818cf8";
  }
}
