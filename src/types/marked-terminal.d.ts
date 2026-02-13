declare module "marked-terminal" {
  interface TerminalRendererOptions {
    reflowText?: boolean;
    showSectionPrefix?: boolean;
    tab?: number;
    width?: number;
    tableOptions?: {
      chars?: Record<string, string>;
      style?: Record<string, string[]>;
    };
    [key: string]: unknown;
  }

  export default class TerminalRenderer {
    constructor(options?: TerminalRendererOptions);
  }
}
