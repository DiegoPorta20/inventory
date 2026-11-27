import { ConsoleLogger, type LogLevel } from '@nestjs/common';

/** Nest logger that writes one JSON object per line, ready for a log collector. */
export class JsonLogger extends ConsoleLogger {
  protected override printMessages(
    messages: unknown[],
    context = '',
    logLevel: LogLevel = 'log',
    writeStreamType?: 'stdout' | 'stderr',
  ): void {
    const stream = writeStreamType === 'stderr' ? process.stderr : process.stdout;
    for (const message of messages) {
      stream.write(
        `${JSON.stringify({
          time: new Date().toISOString(),
          level: logLevel,
          context,
          message: typeof message === 'string' ? message : this.stringifyMessage(message, logLevel),
        })}\n`,
      );
    }
  }
}