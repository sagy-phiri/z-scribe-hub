import { auth, defineMcp } from "@lovable.dev/mcp-js";
import { SUPABASE_PROJECT_REF } from "@/integrations/supabase/client";
import getMyProfile from "./tools/get-my-profile";
import listPracticeQuestions from "./tools/list-practice-questions";

export default defineMcp({
  name: "z-scribe-study-hub",
  title: "Z-Scribe Study Hub",
  version: "0.1.0",
  instructions:
    "Tools for Z-Scribe, an LGCSE study hub. Use `get_my_profile` to see the student's subjects and goals, and `list_practice_questions` to fetch approved practice questions.",
  auth: auth.oauth.issuer({
    issuer: `https://${SUPABASE_PROJECT_REF}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [getMyProfile, listPracticeQuestions],
});
