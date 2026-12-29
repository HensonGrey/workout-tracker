import { useEffect, useState } from 'react';
import { Keyboard, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet, useSheet } from '@/components/sheet';

type Dialog = {
  title: string;
  message?: string;
  /** The confirming button; without `onConfirm` the dialog only informs and shows OK. */
  action?: string;
  cancel?: string;
  destructive?: boolean;
  onConfirm?: () => void;
};

let present: (dialog: Dialog) => void = () => {};

/** Shows the app's own dialog in place of the system alert. */
export function showDialog(dialog: Dialog) {
  Keyboard.dismiss();
  present(dialog);
}

/** Draws the dialogs opened with `showDialog`; the root layout renders it once. */
export function DialogHost() {
  const [dialog, setDialog] = useState<Dialog>({ title: '' });
  const sheet = useSheet();
  const { show } = sheet;
  const { title, message, action = 'OK', cancel = 'Cancel', destructive, onConfirm } = dialog;

  useEffect(() => {
    present = (next) => {
      setDialog(next);
      show();
    };
    return () => { present = () => {}; };
  }, [show]);

  return (
    <Sheet {...sheet} centered>
      <View accessibilityRole="alert" className="max-h-full w-full max-w-[400px] gap-5 self-center rounded-cover bg-background p-6">
        <ScrollView className="grow-0" contentContainerClassName="gap-3">
          <Text accessibilityRole="header" className="text-heading font-semibold text-text">{title}</Text>
          {message ? <Text className="text-body text-muted">{message}</Text> : null}
        </ScrollView>
        <View className="gap-2">
          <Button label={action} variant={destructive ? 'destructive' : 'primary'} onPress={() => sheet.close(onConfirm)} />
          {onConfirm ? <Button label={cancel} variant="secondary" onPress={() => sheet.close()} /> : null}
        </View>
      </View>
    </Sheet>
  );
}
