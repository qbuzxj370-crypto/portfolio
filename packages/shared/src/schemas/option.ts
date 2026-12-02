import { z } from "zod";
import { idSchema, textSchema } from "./common.ts";

export const optionItemSchema = z
  .object({
    id: idSchema,
    label: textSchema,
    active: z.boolean(),
    order: z.number().int().positive(),
  })
  .strict();

/** categories.json: 프로젝트 "카테고리" (기술과 무관한 구분, DATA_MODEL 4.3) */
export const optionListSchema = z
  .object({ items: z.array(optionItemSchema) })
  .strict()
  .superRefine(({ items }, ctx) => {
    if (new Set(items.map((item) => item.id)).size !== items.length) {
      ctx.addIssue({ code: "custom", message: "Option IDs must be unique." });
    }
    if (new Set(items.map((item) => item.order)).size !== items.length) {
      ctx.addIssue({ code: "custom", message: "Option orders must be unique." });
    }
  });

export const techGroupSchema = z
  .object({
    id: idSchema,
    label: textSchema,
    order: z.number().int().positive(),
  })
  .strict();

export const techStackItemSchema = optionItemSchema
  .extend({
    /** Simple Icons slug. 공식 로고가 없으면 null */
    icon: z
      .string()
      .regex(/^[a-z0-9]+$/, "Invalid icon slug.")
      .nullable(),
    group: idSchema,
    summary: z.array(textSchema.max(120)).max(5),
  })
  .strict();

export const techStackListSchema = z
  .object({
    groups: z.array(techGroupSchema).min(1),
    items: z.array(techStackItemSchema),
  })
  .strict()
  .superRefine(({ groups, items }, ctx) => {
    const groupIds = new Set(groups.map((group) => group.id));
    if (groupIds.size !== groups.length) {
      ctx.addIssue({ code: "custom", message: "Group IDs must be unique." });
    }
    if (new Set(items.map((item) => item.id)).size !== items.length) {
      ctx.addIssue({ code: "custom", message: "Option IDs must be unique." });
    }
    items.forEach((item, index) => {
      if (!groupIds.has(item.group)) {
        ctx.addIssue({ code: "custom", path: ["items", index, "group"], message: "Unknown group." });
      }
    });
  });

export type OptionItem = z.infer<typeof optionItemSchema>;
export type OptionList = z.infer<typeof optionListSchema>;
export type TechGroup = z.infer<typeof techGroupSchema>;
export type TechStackItem = z.infer<typeof techStackItemSchema>;
export type TechStackList = z.infer<typeof techStackListSchema>;
