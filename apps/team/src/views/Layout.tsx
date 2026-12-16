import type { FC, PropsWithChildren } from 'hono/jsx';

const STYLE = `
  :root { color-scheme: light dark; }
  body { font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; margin: 0;
         background: #f6f7f9; color: #1c2024; }
  main.page { max-width: 860px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 20px; margin: 0 0 16px; }
  a { color: #0b57d0; }
  .card { background: #fff; border: 1px solid #e3e5e8; border-radius: 10px; padding: 20px; margin: 16px 0; }
  .muted { color: #5f6b76; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e3e5e8; }
  th { font-weight: 600; }
  input[type=text], input[type=email] { padding: 8px 10px; border: 1px solid #c6ccd2; border-radius: 6px;
         width: 100%; box-sizing: border-box; font: inherit; }
  label { display: block; margin: 12px 0 4px; font-weight: 600; }
  button { margin-top: 16px; padding: 8px 16px; border: 0; border-radius: 6px; cursor: pointer;
           background: #0b57d0; color: #fff; font: inherit; }
  button.ghost { background: transparent; color: #0b57d0; border: 1px solid #c6ccd2; }
  .error { color: #b3261e; }
  .severity-critical, .severity-high { color: #b3261e; font-weight: 600; }
  .severity-medium { color: #8a6d00; }
  @media (prefers-color-scheme: dark) {
    body { background: #14171a; color: #e8eaed; }
    .card { background: #1c2024; border-color: #33383d; }
    .muted { color: #9aa4ae; }
    th, td { border-color: #33383d; }
    input { background: #14171a; color: #e8eaed; border-color: #454b52; }
    a { color: #8ab4f8; }
    button { background: #8ab4f8; color: #14171a; }
    button.ghost { background: transparent; color: #8ab4f8; border-color: #454b52; }
  }
`;

export const Layout: FC<PropsWithChildren<{ title: string }>> = (props) => (
  <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{props.title}</title>
      <style dangerouslySetInnerHTML={{ __html: STYLE }} />
    </head>
    <body>
      <main class="page">{props.children}</main>
    </body>
  </html>
);
