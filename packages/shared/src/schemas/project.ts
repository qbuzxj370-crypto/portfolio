import { z } from "zod";
import { idSchema, periodSchema, textSchema, uniqueIds, urlSchema } from "./common.ts";

const diagramNodeSchema = z
  .object({
    label: textSchema.max(24),
    sub: textSchema.max(24).nullable(),
    emphasis: z.boolean(),
  })
  .strict();

export const diagramSchema = z
  .object({
    nodes: z
      .array(diagramNodeSchema)
      .min(2)
      .max(6)
      .refine((nodes) => nodes.filter((node) => node.emphasis).length <= 1, {
        message: "At most one node can be emphasized.",
      }),
  })
  .strict();

/** 프로젝트 객체 (refine 전). 생성 스키마가 order를 빼려면 refine 전 객체가 필요하다 */
const projectObject = z
  .object({
    id: idSchema,
    title: textSchema,
    description: textSchema,
    context: textSchema.max(300).nullable(),
    period: periodSchema,
    type: z.enum(["personal", "team"]),
    teamSize: z.number().int().min(2).nullable(),
    categories: z.array(idSchema).refine(uniqueIds, "Duplicate category."),
    role: z.array(textSchema).refine(uniqueIds, "Duplicate role."),
    techStack: z.array(idSchema).refine(uniqueIds, "Duplicate tech."),
    highlights: z.array(textSchema),
    links: z
      .object({
        notion: urlSchema.nullable(),
        github: urlSchema.nullable(),
        demo: urlSchema.nullable(),
      })
      .strict(),
    image: z
      .string()
      .regex(/^\/images\/projects\/[a-z0-9][a-z0-9-]*\.(?:jpg|jpeg|png|webp)$/, "Invalid image path.")
      .nullable(),
    diagram: diagramSchema.nullable(),
    featured: z.boolean(),
    order: z.number().int().positive(),
  })
  .strict();

const teamSizeRule = (project: { type: "personal" | "team"; teamSize: number | null }) =>
  project.type === "team" || project.teamSize === null;
const teamSizeIssue = { message: "teamSize must be null for personal projects.", path: ["teamSize"] };

export const projectSchema = projectObject.refine(teamSizeRule, teamSizeIssue);

/** 생성 요청: order는 Worker가 현재 최대값 + 1로 할당한다 */
export const projectCreateSchema = projectObject.omit({ order: true }).refine(teamSizeRule, teamSizeIssue);

export type Project = z.infer<typeof projectSchema>;
export type ProjectCreate = z.infer<typeof projectCreateSchema>;
export type DiagramNode = z.infer<typeof diagramNodeSchema>;
