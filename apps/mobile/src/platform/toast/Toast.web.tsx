import { Toaster, toast } from 'sonner';
import { useTheme } from '../appearance/appearance';
import { useReduceMotion } from '../motion/motion';

export function ToastHost({ channel }: { channel: string }) {
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  return (
    <Toaster
      id={channel}
      position="top-center"
      duration={4000}
      visibleToasts={1}
      toastOptions={{
        style: {
          fontFamily: 'Inter_400Regular, sans-serif',
          fontSize: 16,
          color: colors.cardText,
          background: colors.card,
          borderColor: colors.cardBorder,
          ...(reduceMotion && { transition: 'none', animation: 'none' }),
        },
      }}
    />
  );
}
export function showRecoveryToast(channel: string, id: string) {
  toast.success('Your activity is now saved', { id, toasterId: channel });
}
export function dismissActivityToasts() {
  toast.dismiss();
}
export function showMessageToast(channel: string, message: string) {
  toast.error(message, { toasterId: channel });
}
