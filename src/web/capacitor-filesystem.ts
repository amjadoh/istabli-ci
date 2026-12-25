export const Directory = { Cache: "CACHE", Documents: "DOCUMENTS", Data: "DATA" } as const;
export const Encoding = { UTF8: "utf8" } as const;
export const Filesystem = {
  stat: async (..._args: unknown[]): Promise<unknown> => {
    throw new Error("حفظ الملفات من التطبيق متاح في تطبيق الجوال فقط");
  },
  writeFile: async (..._args: unknown[]): Promise<{ uri: string }> => {
    throw new Error("حفظ الملفات من التطبيق متاح في تطبيق الجوال فقط");
  },
};
