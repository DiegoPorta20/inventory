import { Logger, type INestApplication } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { z, type ZodType } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe.js';

const ROUTE_ARGS_METADATA = '__routeArguments__';
const PARAMTYPE_BODY = 3;
const PARAMTYPE_QUERY = 4;

type JsonSchema = Record<string, unknown>;
interface RouteArg {
  pipes?: unknown[];
}
interface OperationSchemas {
  body?: JsonSchema;
  query?: JsonSchema;
}
interface Operation {
  operationId?: string;
  requestBody?: unknown;
  parameters?: unknown[];
}

function toJsonSchema(schema: ZodType): JsonSchema {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
  }) as JsonSchema;
  return rest;
}

function schemaOf(arg: RouteArg | undefined): JsonSchema | undefined {
  const pipe = arg?.pipes?.find((candidate) => candidate instanceof ZodValidationPipe) as
    | ZodValidationPipe<unknown>
    | undefined;
  return pipe ? toJsonSchema(pipe.schema as ZodType) : undefined;
}

/** The API validates with zod, so the request schemas are read from the validation pipes. */
function collectOperationSchemas(app: INestApplication): Map<string, OperationSchemas> {
  const found = new Map<string, OperationSchemas>();
  const controllers = [...app.get(ModulesContainer).values()].flatMap((module) => [
    ...module.controllers.values(),
  ]);
  for (const wrapper of controllers) {
    const controller = wrapper.metatype;
    if (!controller) continue;
    for (const method of Object.getOwnPropertyNames(controller.prototype)) {
      if (method === 'constructor') continue;
      const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) as
        | Record<string, RouteArg>
        | undefined;
      if (!args) continue;
      const entries = Object.entries(args);
      const body = schemaOf(entries.find(([key]) => key.startsWith(`${PARAMTYPE_BODY}:`))?.[1]);
      const query = schemaOf(entries.find(([key]) => key.startsWith(`${PARAMTYPE_QUERY}:`))?.[1]);
      if (body || query) found.set(`${controller.name}_${method}`, { body, query });
    }
  }
  return found;
}

function queryParameters(schema: JsonSchema): unknown[] {
  const properties = (schema['properties'] ?? {}) as Record<string, JsonSchema>;
  const required = new Set((schema['required'] ?? []) as string[]);
  return Object.entries(properties).map(([name, property]) => ({
    name,
    in: 'query',
    required: required.has(name),
    schema: property,
  }));
}

export function setupApiDocs(app: INestApplication, apiPrefix: string): void {
  const config = new DocumentBuilder()
    .setTitle('Inventory API')
    .setDescription(
      'Sessions use httpOnly cookies set by POST /auth/login. Request bodies and query strings are described from the validation schemas.',
    )
    .setVersion('1.0')
    .addCookieAuth('access_token')
    .build();
  const document = SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controllerKey, methodKey) => `${controllerKey}_${methodKey}`,
  });

  const schemas = collectOperationSchemas(app);
  for (const path of Object.values(document.paths)) {
    for (const operation of Object.values(path as Record<string, Operation>)) {
      const described = operation.operationId ? schemas.get(operation.operationId) : undefined;
      if (!described) continue;
      if (described.body) {
        operation.requestBody = {
          required: true,
          content: { 'application/json': { schema: described.body } },
        };
      }
      if (described.query) operation.parameters = queryParameters(described.query);
    }
  }

  SwaggerModule.setup(`${apiPrefix}/docs`, app, document, { jsonDocumentUrl: `${apiPrefix}/docs-json` });
  new Logger('ApiDocs').log(`OpenAPI docs at /${apiPrefix}/docs`);
}
