import core from "@/data/company_patterns.json";
import extra from "@/data/companies_extra.json";
import type { Company } from "./types";

export const companies = [...core, ...extra] as Company[];

export function getCompany(slug: string): Company | undefined {
  return companies.find((c) => c.slug === slug.toLowerCase());
}
