import {
  AssignmentType,
  Direction,
  CategoryItem,
  ConstraintMode,
  IdeaSegments,
} from "@/types/generator";

const hasTag = (item: CategoryItem, tag: string) =>
  item.tags?.includes(tag) ?? false;

export const itemMatchesFilters = (
  item: CategoryItem,
  direction?: Direction,
  type?: AssignmentType,
  constraintMode?: ConstraintMode,
) => {
  const directionMatch = !direction || item.directions.includes(direction);
  const typeMatch =
    !type || !item.typeCompatibility || item.typeCompatibility.includes(type);
  const constraintMatch =
    !constraintMode ||
    constraintMode === "random" ||
    !item.constraintModes ||
    item.constraintModes.includes(constraintMode);

  return directionMatch && typeMatch && constraintMatch;
};

export const isCompatibleCombination = (
  segments: Partial<IdeaSegments>,
  constraintMode?: ConstraintMode,
) => {
  const productForm = segments.productForm;

  if (
    constraintMode === "withoutPower" &&
    productForm &&
    (/\bsensor(?!lo)/i.test(productForm.text) ||
      /\bapp\b/i.test(productForm.text))
  ) {
    return false;
  }

  if (
    constraintMode === "withoutApp" &&
    productForm &&
    /\bapp\b/i.test(productForm.text)
  ) {
    return false;
  }

  if (
    constraintMode === "waterResistant" &&
    segments.market &&
    !hasTag(segments.market, "wetEnvironment") &&
    ![
      "ma-wateroverlast",
      "ma-station",
      "ma-schoolplein",
      "ma-badkamer",
      "ma-sportclub",
    ].includes(segments.market.id)
  ) {
    return false;
  }

  if (
    constraintMode === "scaleModelSafe" &&
    productForm &&
    hasTag(productForm, "nonSpatial")
  ) {
    return false;
  }

  return true;
};
