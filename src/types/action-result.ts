export type ActionResult =
  | { isSuccess: true; id: string }
  | { isSuccess: false; message: string; fieldErrors?: Partial<Record<string, string[]>> };
