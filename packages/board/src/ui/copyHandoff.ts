import { toast } from 'sonner';

/** Copies a rendered handoff and says whether it worked. */
export async function copyHandoff(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard access can be missing or refused in an insecure context.
    toast.error('Could not copy the handoff to the clipboard');
    return false;
  }
  toast.success('Handoff copied');
  return true;
}
