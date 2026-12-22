const handle = { remove: async () => {} };
export const App = {
  addListener: async (_event: string, _listener: (state: any) => void) => handle,
  minimizeApp: async () => {},
  exitApp: async () => {},
  getInfo: async () => ({ version: "web", build: "0" }),
};
