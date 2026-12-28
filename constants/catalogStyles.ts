import { StyleSheet } from "react-native";
import type { AppColors } from "./displayTheme";

export const createCatalogStyles = (c: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas, padding: 20 },
  title: { fontSize: 32, fontWeight: "800", color: c.forest, marginBottom: 8 },
  text: { fontSize: 16, color: c.muted, lineHeight: 24 },
  input: {
    backgroundColor: c.paper,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    marginVertical: 8,
    fontSize: 16,
  },
  card: {
    padding: 18,
    backgroundColor: c.paper,
    borderRadius: 14,
    marginVertical: 6,
    gap: 8,
    borderWidth: 1,
    borderColor: c.line,
  },
  name: { fontSize: 18, fontWeight: "600", color: c.forest },
  button: {
    backgroundColor: c.primary,
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
    marginVertical: 8,
  },
  buttonText: { color: c.onPrimary, fontWeight: "600", fontSize: 16 },
  link: { color: c.green, paddingVertical: 12, fontSize: 16 },
  error: { color: c.error, marginVertical: 8 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: c.pale,
    borderRadius: 18,
    marginRight: 8,
  },
  selected: { backgroundColor: c.primary },
});
