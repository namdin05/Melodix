const required = (name: string, value: string | undefined) => {
  if (!value) throw new Error(`${name} is missing. Copy apps/mobile/.env.example to apps/mobile/.env.local.`);
  return value;
};

// EXPO_PUBLIC_* values are inlined at build time, so they must be referenced literally.
export const config = {
  supabaseUrl: required("EXPO_PUBLIC_SUPABASE_URL", process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseKey: required("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  webUrl: required("EXPO_PUBLIC_WEB_URL", process.env.EXPO_PUBLIC_WEB_URL).replace(/\/$/, "")
};
