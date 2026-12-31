import { useMachineActionPathnames } from "@/components/navigation/exercise-navigation-context";
import { useThemedStyles } from '@/contexts/DisplayContext';
import React from "react";
import { Pressable, Text, View } from "react-native";
import { Link, useRouter } from "expo-router";
import { useHelpRequest } from "@/contexts/HelpRequestContext";
import { createCatalogStyles } from "@/constants/catalogStyles";
export default function MachineWorkoutActions({
  code,
  exerciseName,
}: {
  code: string;
  exerciseName: string;
}) {
  const s = useThemedStyles(createCatalogStyles);

  const { activeRequest } = useHelpRequest();
  const router = useRouter();
  const actionPaths = useMachineActionPathnames();
  const help = async () => {
    if (activeRequest) {
      router.push(actionPaths.help);
      return;
    }
    router.push({ pathname: actionPaths.help, params: { equipmentCode: code, exerciseName } });
  };
  return (
    <View>
      <View style={s.row}>
        <Pressable onPress={help}>
          <Text style={s.link}>
            {activeRequest ? "View staff help" : "Call staff"}
          </Text>
        </Pressable>
        <Link
          href={{ pathname: actionPaths.report, params: { code } }}
          style={s.link}
        >
          Report machine
        </Link>
      </View>
    </View>
  );
}
