import { render } from "@testing-library/react-native";
import { Text } from "react-native";
import { BackgroundCanvas } from "@/components/display/BackgroundCanvas";
import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";

jest.mock("@/components/display/BackgroundArt", () => ({ BackgroundArt: () => null }));
jest.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => {
    const { View } = jest.requireActual("react-native");
    return <View testID="opaque-page-backdrop">{children}</View>;
  },
}));

it("covers underlying content on ordinary sliding pages", () => {
  const screen = render(<BackgroundCanvas><ScreenBackdrop options={{}}><Text>Detail</Text></ScreenBackdrop></BackgroundCanvas>);
  expect(screen.getAllByTestId("opaque-page-backdrop", { includeHiddenElements: true })).toHaveLength(2);
  expect(screen.getByText("Detail")).toBeTruthy();
});

it.each(["containedTransparentModal", "transparentModal"] as const)(
  "keeps the underlying machine visible for %s sheets", (presentation) => {
    const screen = render(<ScreenBackdrop options={{ presentation }}><Text>Sheet</Text></ScreenBackdrop>);
    expect(screen.queryByTestId("opaque-page-backdrop")).toBeNull();
    expect(screen.getByText("Sheet")).toBeTruthy();
  },
);
