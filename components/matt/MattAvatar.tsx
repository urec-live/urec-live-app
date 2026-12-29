import { View } from "react-native";
import { useDisplay } from "@/contexts/DisplayContext";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";
const colors = { ink: "#163D34", border: "#D7E7DC", blue: "#377E71" };

export function MattAvatar({
  size,
  speaking = false,
  celebrating = false,
}: {
  size: number;
  speaking?: boolean;
  celebrating?: boolean;
}) {
  const { dark } = useDisplay();
  const headphones = dark ? "#F3F7EE" : colors.ink;
  return (
    <View accessible accessibilityLabel={`Matt, your workout trainer`}>
      <Svg width={size} height={size} viewBox="0 0 160 160">
        <Ellipse cx="80" cy="143" rx="45" ry="7" fill={colors.border} />
        <Path
          d="M40 110 Q12 110 23 85 M120 110 Q148 100 139 80"
          stroke={"#7CD9BC"}
          strokeWidth="14"
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M42 124 Q28 100 36 65 Q39 32 80 29 Q121 32 124 65 Q132 100 118 124 Q104 141 80 133 Q56 141 42 124"
          fill={"#7CD9BC"}
        />
        <Ellipse cx="56" cy="132" rx="14" ry="9" fill={"#7CD9BC"} />
        <Ellipse cx="104" cy="132" rx="14" ry="9" fill={"#7CD9BC"} />
        {!celebrating ? (
          <Path
            d="M55 78 Q61 72 67 78 M93 78 Q99 72 105 78"
            stroke={colors.ink}
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <>
            <Ellipse
              cx="61"
              cy="76"
              rx="5"
              ry={celebrating ? 4 : 8}
              fill={colors.ink}
            />
            <Ellipse
              cx="99"
              cy="76"
              rx="5"
              ry={celebrating ? 4 : 8}
              fill={colors.ink}
            />
          </>
        )}
        {speaking ? (
          <Ellipse cx="80" cy="98" rx="9" ry="12" fill={colors.ink} />
        ) : (
          <Path
            d="M67 94 Q80 109 93 94"
            fill="none"
            stroke={colors.ink}
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}
        <Ellipse cx="48" cy="92" rx="7" ry="4" fill="#FFFFFF" opacity={0.4} />
        <Ellipse cx="112" cy="92" rx="7" ry="4" fill="#FFFFFF" opacity={0.4} />
        <>
          <Path
            d="M33 83 V64 Q33 20 80 20 Q127 20 127 64 V83"
            fill="none"
            stroke={headphones}
            strokeWidth="8"
          />
          <Rect x="26" y="65" width="16" height="30" rx="8" fill={headphones} />
          <Rect
            x="118"
            y="65"
            width="16"
            height="30"
            rx="8"
            fill={headphones}
          />
        </>
        {celebrating && (
          <>
            <Path
              d="M17 32 L20 22 M139 32 L145 23 M12 52 L5 49"
              stroke={colors.blue}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <Circle cx="131" cy="13" r="4" fill={"#7CD9BC"} />
          </>
        )}
      </Svg>
    </View>
  );
}
