import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function RootHtml({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://urec.trainwise.tech/" />
        <meta property="og:title" content="UREC Live" />
        <meta
          property="og:description"
          content="Check live gym occupancy and equipment availability at UNC Charlotte University Recreation."
        />
        <meta property="og:image" content="https://urec.trainwise.tech/urec-live-linkedin-wide.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="627" />
        <meta property="og:image:alt" content="UREC Live logo" />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
