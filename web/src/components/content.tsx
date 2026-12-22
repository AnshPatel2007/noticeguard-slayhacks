"use client";

// The About ("How it works") and Privacy pages. Long-form text lives here in both languages,
// written to the same plain-language standard as the interface. Every privacy statement is one
// we can show is true (and most are checked by the end-to-end privacy tests).

import Link from "next/link";
import type { ReactNode } from "react";
import { useLang } from "@/i18n/lang";
import { CITATIONS } from "@/engine/rules/citations.data";
import { Card, ExternalLink } from "./ui";

const REPO = "https://github.com/AnshPatel2007/noticeguard-slayhacks";

function Page({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      <p className="mt-3 text-xl text-muted">{lead}</p>
      <div className="mt-8 space-y-6">{children}</div>
    </main>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <Card id={id} className={id ? "scroll-mt-4" : undefined}>
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-2 space-y-3 text-lg">{children}</div>
    </Card>
  );
}

export function About() {
  const { lang, date } = useLang();
  const checked = CITATIONS.map((c) => c.retrieved).sort().at(-1) ?? "";
  if (lang === "es") {
    return (
      <Page title="Cómo funciona" lead="NoticeGuard es un prototipo. Intenta explicar una carta de SNAP o Medicaid: qué significa, qué hacer y para cuándo.">
        <Section id="test-version" title="Esta es una versión de prueba">
          <p>NoticeGuard es un prototipo de investigación hecho para el hackathon SLAY HACKS 2026. Es solo para hacer pruebas con cartas inventadas, como nuestros ejemplos.</p>
          <p><strong>No lo use para tomar decisiones sobre beneficios reales.</strong> En nuestra prueba final cometió un error grave en 3 de 50 cartas inventadas.</p>
          <p>Sus reglas vienen de regulaciones federales. Las comparamos con el texto de las regulaciones con ayuda de la IA. Ningún abogado, oficina de ayuda legal ni agencia de beneficios lo ha revisado ni aprobado.</p>
          <p>Si tiene una carta real, llame a la oficina que la envió o a la ayuda legal gratuita.</p>
        </Section>
        <Section title="Lee su carta con reglas, no con un chatbot">
          <p>NoticeGuard busca fechas, números de teléfono y los documentos que piden. Usa reglas que escribimos. Marca en la carta los datos que encuentra, para que usted pueda revisarlos.</p>
          <p>Puede pasar por alto cosas que sí están en la carta. En nuestra prueba final, 5 de 10 avisos de &quot;no encontramos&quot; estaban equivocados. Búsquelo usted también.</p>
        </Section>
        <Section title="Por qué le pedimos revisar">
          <p>Una fecha equivocada le podría costar sus beneficios. Por eso le mostramos la fecha clave junto a las palabras de su carta, y le pedimos que la confirme antes de usarla.</p>
          <p>La fecha clave que mostramos puede estar equivocada, y podemos omitir un paso. Lea toda la carta.</p>
          <p>Si su carta da dos fechas para lo mismo, se las mostramos las dos y le sugerimos la más temprana.</p>
        </Section>
        <Section title="Sus derechos">
          <p>Intentamos mostrar un derecho solo cuando aplica a la carta, pero podemos equivocarnos. En nuestra prueba final, mostramos un derecho que no aplicaba en 1 de 50 cartas. Cada derecho muestra el texto de la regla federal de donde viene.</p>
          <p>Las reglas de cada estado son distintas. Los plazos de audiencia de Medicaid cambian según el estado, así que solo usamos el plazo que dice su carta.</p>
          <p>Texto de las reglas revisado el {date(checked, "plain")}.</p>
        </Section>
        <Section title="Lo que no puede hacer">
          <ul className="list-disc space-y-2 pl-6">
            <li>No es asesoría legal. Su carta y su oficina tienen la última palabra.</li>
            <li>Está hecho solo para cartas de SNAP y Medicaid.</li>
            <li>Puede omitir un paso que la carta exige.</li>
            <li>Puede confundir el tipo de carta sin preguntarle. Puede advertir de una estafa cuando la carta no lo es.</li>
            <li>Puede leer mal una foto. Revise siempre los datos clave.</li>
          </ul>
        </Section>
        <Section title="Cómo lo probamos">
          <p>Programas de IA escribieron 100 cartas inventadas, muchas basadas en avisos públicos. Usamos 30 para construir NoticeGuard. Guardamos 50 selladas para una sola prueba final, y 20 de reserva.</p>
          <p>Contamos como error grave una fecha equivocada mostrada como segura, un paso obligatorio que falta, un derecho que no aplica, o decir que no hay nada que hacer cuando sí lo hay.</p>
          <p><strong>Nuestra meta era cero. En la prueba final, NoticeGuard cometió un error grave en 3 de 50 cartas.</strong> En 2 omitió un paso obligatorio. En 1 mostró un derecho que no aplicaba.</p>
          <p>También usamos un programa que completó la pantalla de revisión con las respuestas correctas. No participó ninguna persona. Aun así, el plan tuvo un error grave en 2 de 50 cartas.</p>
          <p>En 9 cartas se equivocó en el tipo de carta sin preguntar. En 2 de esas advirtió de una estafa cuando no lo era.</p>
          <p>No lo hemos probado con personas que reciben estas cartas.</p>
          <p><ExternalLink href={REPO}>Vea el código y las pruebas</ExternalLink></p>
        </Section>
      </Page>
    );
  }
  return (
    <Page title="How it works" lead="NoticeGuard is a prototype. It tries to explain a SNAP or Medicaid letter: what it means, what to do, and by when.">
      <Section id="test-version" title="This is a test version">
        <p>NoticeGuard is a research prototype made for the SLAY HACKS 2026 hackathon. It is only for testing with made-up letters, like our examples.</p>
        <p><strong>Don&apos;t use it to make decisions about real benefits.</strong> In our final test, it made a harmful mistake on 3 of 50 made-up letters.</p>
        <p>Its rules come from federal regulations. We checked them against the regulation text with help from AI. No lawyer, legal aid office or benefits agency has reviewed or approved it.</p>
        <p>If you have a real letter, call the office that sent it, or free legal aid.</p>
      </Section>
      <Section title="It reads your letter with rules, not a chatbot">
        <p>NoticeGuard looks for dates, phone numbers, and the papers they want. It uses rules we wrote. It marks the facts it finds in the letter, so you can check them.</p>
        <p>It can miss things that are in the letter. In our final test, 5 of 10 &quot;we couldn&apos;t find&quot; notes were wrong. Look for yourself too.</p>
      </Section>
      <Section title="Why we ask you to check">
        <p>A wrong date could cost you your benefits. So we show you the key date next to your letter&apos;s own words, and ask you to confirm it before you use it.</p>
        <p>The key date we show can be wrong, and we can leave out a step. Read the whole letter.</p>
        <p>If your letter gives two dates for the same thing, we show you both and suggest the earlier one.</p>
      </Section>
      <Section title="Your rights">
        <p>We try to show a right only when it fits the letter, but we can get this wrong. In our final test, we showed a right that didn&apos;t apply on 1 of 50 letters. Each right shows the text of the federal rule it comes from.</p>
        <p>Each state&apos;s rules are different. Medicaid hearing deadlines vary by state, so we only use the deadline in your letter.</p>
        <p>Rule text last checked {date(checked, "plain")}.</p>
      </Section>
      <Section title="What it can't do">
        <ul className="list-disc space-y-2 pl-6">
          <li>It isn&apos;t legal advice. Your letter and your office have the final word.</li>
          <li>It is made only for SNAP and Medicaid letters.</li>
          <li>It can leave out a step the letter requires.</li>
          <li>It can get the kind of letter wrong without asking you. It can warn of a scam when the letter isn&apos;t one.</li>
          <li>It can misread a photo. Always check the key facts.</li>
        </ul>
      </Section>
      <Section title="How we tested it">
        <p>AI programs wrote 100 made-up letters, many modeled on public notices. We used 30 to build NoticeGuard. We kept 50 sealed for one final test, and 20 in reserve.</p>
        <p>We count these as harmful mistakes: a wrong date shown as sure, a required step left out, a right that doesn&apos;t apply, or &quot;nothing to do&quot; when there is something to do.</p>
        <p><strong>Our goal was zero. In the final test, NoticeGuard made a harmful mistake on 3 of 50 letters.</strong> On 2, it left out a required step. On 1, it showed a right that didn&apos;t apply.</p>
        <p>We also used a computer script to fill in the check screen with the right answers. No real person took part. Even then, the plan had a harmful mistake on 2 of 50 letters.</p>
        <p>On 9 letters, it got the kind of letter wrong without asking. On 2 of those, it warned of a scam when the letter wasn&apos;t one.</p>
        <p>We haven&apos;t tested it with people who get these letters.</p>
        <p><ExternalLink href={REPO}>See the code and the tests</ExternalLink></p>
      </Section>
    </Page>
  );
}

export interface VendorGroup { id: string; package: string; version: string; mb: number; files: number }

const PURPOSE: Record<string, { en: string; es: string }> = {
  "ocr-worker": { en: "Reads text from photos (runs in the background in your browser)", es: "Lee el texto de las fotos (funciona en segundo plano en su navegador)" },
  "ocr-core": { en: "The photo-reading engine. Your browser downloads only one version", es: "El motor que lee fotos. Su navegador descarga solo una versión" },
  "ocr-eng": { en: "English reading model for photos", es: "Modelo de lectura en inglés para fotos" },
  "ocr-spa": { en: "Spanish reading model, only for Spanish letters", es: "Modelo de lectura en español, solo para cartas en español" },
  pdf: { en: "Reads the text inside PDF files", es: "Lee el texto de los archivos PDF" },
};

export function Privacy({ groups }: { groups: VendorGroup[] }) {
  const { lang } = useLang();
  const es = lang === "es";
  const files = (
    <ul className="space-y-2">
      {groups.map((g) => (
        <li key={g.id} className="rounded-control border border-line bg-paper p-3">
          <span className="block font-semibold">{PURPOSE[g.id]?.[lang] ?? g.id}</span>
          <span className="text-base text-muted">{g.package} {g.version} · {es ? "unos" : "about"} {g.mb.toFixed(1)} MB</span>
        </li>
      ))}
    </ul>
  );
  if (es) {
    return (
      <Page title="Privacidad" lead="Lo más importante: su carta se lee en su navegador, en su dispositivo. Nuestro sitio son solo archivos fijos. No hay código de servidor que pueda recibir su carta.">
        <Section title="Lo básico">
          <ul className="list-disc space-y-2 pl-6">
            <li>No hay cuentas, anuncios, analítica ni cookies de rastreo.</li>
            <li>No enviamos su carta a ninguna empresa de inteligencia artificial.</li>
            <li>Su carta se guarda solo en esta pestaña del navegador, para que no se pierda si recarga la página. Al cerrar la pestaña se borra. &quot;Terminé: borrar esta carta&quot; la borra enseguida. Las fotos nunca se guardan.</li>
          </ul>
        </Section>
        <Section title="Lo que ve nuestro proveedor de hosting">
          <p>Como en cualquier sitio web, nuestro proveedor (Vercel) ve datos normales de cada pedido: su dirección IP, la página o el archivo que pide y la hora.</p>
          <p>Nuestras páginas nunca ponen su carta, su número de caso ni sus respuestas en una dirección web. Los archivos que carga pueden mostrar qué funciones usó. Por ejemplo, cargar el modelo de español muestra que leyó una foto en español.</p>
        </Section>
        <Section title="Archivos que este sitio puede cargar">
          <p>Además de las páginas, el código, los estilos y la letra del sitio, estas herramientas se descargan de este mismo sitio solo cuando las usa:</p>
          {files}
        </Section>
        <Section title="Usarlo sin internet">
          <p>Después de su primera visita, su navegador guarda una copia de los archivos de NoticeGuard para que pueda abrirse sin internet. Las herramientas para leer fotos y PDF se guardan después de usarlas una vez con internet.</p>
          <p>Esa copia tiene solo los archivos de la aplicación, nunca nada de su carta. Su navegador puede borrarla con el tiempo.</p>
        </Section>
        <Section title="Cosas fuera de nuestro control">
          <ul className="list-disc space-y-2 pl-6">
            <li>Si su navegador ofrece traducir la página, el texto se puede enviar a un servicio de traducción. Marcamos el texto de su carta para que no se traduzca, y nuestras páginas ya están en inglés y en español.</li>
            <li>Los recordatorios van a la app de calendario de su teléfono, que puede sincronizarse con la nube. Solo dicen &quot;Fecha límite de carta&quot;.</li>
            <li>Al copiar su pedido de audiencia, queda en el portapapeles, que algunos dispositivos sincronizan.</li>
            <li>Las extensiones del navegador pueden leer cualquier página que usted visite.</li>
            <li>Apagamos la revisión de ortografía en los cuadros donde pega su carta o escribe sus datos, porque la revisión mejorada de Chrome envía el texto a Google.</li>
            <li>Algunos teléfonos guardan las fotos en la galería o en una copia en la nube. Bórrelas después si no quiere guardarlas.</li>
            <li>En una computadora compartida o de biblioteca, toque &quot;Terminé: borrar esta carta&quot; al final.</li>
          </ul>
        </Section>
        <Section title="Cómo lo cumplimos">
          <p>La política de seguridad del sitio solo deja que la página se conecte con este mismo sitio, y no deja que los formularios envíen datos a ningún lugar.</p>
          <p>Pruebas automáticas revisan cada versión: ningún pedido a otros sitios, ningún envío de datos y ningún texto de la carta en las direcciones web.</p>
          <p><ExternalLink href={REPO}>El código es abierto</ExternalLink></p>
        </Section>
        <p><Link href="/check/" className="font-semibold text-primary-strong">Revisar una carta</Link></p>
      </Page>
    );
  }
  return (
    <Page title="Privacy" lead="The most important part: your letter is read in your browser, on your device. Our site is only fixed files. There is no server code that could receive your letter.">
      <Section title="The basics">
        <ul className="list-disc space-y-2 pl-6">
          <li>No accounts, ads, analytics, or tracking cookies.</li>
          <li>We don&apos;t send your letter to any AI company.</li>
          <li>Your letter is kept only in this browser tab, so a reload doesn&apos;t lose it. Closing the tab clears it. &quot;Done: clear this letter&quot; clears it right away. Photos are never stored.</li>
        </ul>
      </Section>
      <Section title="What our host can see">
        <p>Like every website, our host (Vercel) sees standard request details: your IP address, the page or file you asked for, and the time.</p>
        <p>Our pages never put your letter, your case number, or your answers in a web address. The files you load can show which features you used. For example, loading the Spanish reading model shows that you read a Spanish photo.</p>
      </Section>
      <Section title="Files this site may load">
        <p>Besides the site&apos;s own pages, code, styles, and font, these tools are downloaded from this same site, only when you use them:</p>
        {files}
      </Section>
      <Section title="Using it without internet">
        <p>After your first visit, your browser keeps a copy of NoticeGuard&apos;s files so it can open without internet. The tools for reading photos and PDFs are kept after you use them once while online.</p>
        <p>That copy holds only the app&apos;s own files, never anything from your letter. Your browser may clear it over time.</p>
      </Section>
      <Section title="Things outside our control">
        <ul className="list-disc space-y-2 pl-6">
          <li>If your browser offers to translate the page, the text may be sent to a translation service. We mark your letter&apos;s text so it isn&apos;t translated, and our pages are already in English and Spanish.</li>
          <li>Reminders go into your phone&apos;s calendar app, which may sync to the cloud. They only say &quot;Letter deadline&quot;.</li>
          <li>Copying your hearing request puts it on your clipboard, which some devices sync.</li>
          <li>Browser extensions can read any page you visit.</li>
          <li>We turn off spell check in the boxes where you paste your letter or type your details, because Chrome&apos;s enhanced spell check sends that text to Google.</li>
          <li>Some phones save photos to your gallery or a cloud backup. Delete them afterward if you don&apos;t want to keep them.</li>
          <li>On a shared or library computer, press &quot;Done: clear this letter&quot; when you finish.</li>
        </ul>
      </Section>
      <Section title="How we make sure">
        <p>The site&apos;s security policy only lets the page connect to this same site, and doesn&apos;t let forms send data anywhere.</p>
        <p>Automated tests check every version: no requests to other websites, no data sent, and no letter text in any web address.</p>
        <p><ExternalLink href={REPO}>The code is open</ExternalLink></p>
      </Section>
      <p><Link href="/check/" className="font-semibold text-primary-strong">Check a letter</Link></p>
    </Page>
  );
}
