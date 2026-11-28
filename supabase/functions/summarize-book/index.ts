import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { title, author, markdown, stage } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    if (typeof markdown !== "string" || !markdown.trim()) {
      return new Response(JSON.stringify({ error: "읽을 본문이 없습니다." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            {
              role: "system",
              content: stage === "notes"
                ? "전체 독서 노트를 여러 구간으로 나누어 읽고 있습니다. 이 구간의 처음부터 끝까지 읽고, 나중에 전체 글을 작성할 사람이 알아야 할 주장, 구체적인 근거와 예시, 반론, 결말을 한국어로 600자 이내로 압축하세요. 기존 구간 메모를 입력받으면 모든 메모를 종합하세요. 서론, 총평, 해시태그는 쓰지 마세요."
                : "당신은 도서 요약 전문가입니다. 제공된 모든 구간을 읽고 전반과 후반에 걸친 핵심 논지와 결론을 반영하세요. 사용자가 제공한 독서 노트/메모를 바탕으로 해당 도서의 핵심 내용을 3~5개의 핵심 포인트로 정리하고, 마지막에 한 줄 총평을 작성해주세요. 한국어로 응답하세요. 마크다운 형식으로 작성하세요.",
            },
            {
              role: "user",
              content: `도서 제목: ${title}\n저자: ${author}\n\n독서 노트:\n${markdown}`,
            },
          ],
          stream: true,
        }),
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI 크레딧이 부족합니다." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(
        JSON.stringify({ error: "AI 요약 생성에 실패했습니다." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("summarize-book error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
