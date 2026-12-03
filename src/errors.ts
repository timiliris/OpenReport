export class OpenReportError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "OpenReportError";
  }
}

export class ProviderError extends OpenReportError {
  constructor(message: string) {
    super(message, "PROVIDER_ERROR");
    this.name = "ProviderError";
  }
}

export class ExtractionError extends OpenReportError {
  constructor(message: string) {
    super(message, "EXTRACTION_ERROR");
    this.name = "ExtractionError";
  }
}

export class PipelineError extends OpenReportError {
  constructor(message: string) {
    super(message, "PIPELINE_ERROR");
    this.name = "PipelineError";
  }
}

export class ConfigError extends OpenReportError {
  constructor(message: string) {
    super(message, "CONFIG_ERROR");
    this.name = "ConfigError";
  }
}
