// // backend/src/modules/assistants/dograh.compiler.workflow.ts

// import { 
//   DigikalaProvider, 
//   KhanoumiProvider, 
//   FidiboProvider, 
//   DivarProvider 
// } from './providers';

// export class DograhCompilerWorkflow {
  
//   static buildWorkflowPayload(params: {
//     assistant: any;
//     existingWorkflow: any;
//     systemToolPrompt: string;
//     activeToolUuids: string[];
//     docUuids: string[];
//   }): any {
//     const { assistant, existingWorkflow, systemToolPrompt, activeToolUuids, docUuids } = params;
//     const dograhAgentId = assistant.dograhAgentId;

//     const digikalaAddon = assistant.addons?.find((a: any) => a.addonSlug === 'digikala' && a.status === 'ACTIVE');
//     const khanoumiAddon = assistant.addons?.find((a: any) => a.addonSlug === 'khanoumi' && a.status === 'ACTIVE');
//     const fidiboAddon = assistant.addons?.find((a: any) => a.addonSlug === 'fidibo' && a.status === 'ACTIVE');
//     const divarAddon = assistant.addons?.find((a: any) => a.addonSlug === 'divar' && a.status === 'ACTIVE');

//     const GLOBAL_LOOKUP_URL = `https://panel.emait.ir/api/v1/integrations/contacts/lookup`;

//     let payload = existingWorkflow && Array.isArray(existingWorkflow.workflow_definition?.nodes) 
//       ? existingWorkflow 
//       : {
//           name: `${assistant.name} - ${assistant.user.phoneNumber}`,
//           workflow_definition: {
//             nodes: [
//               {
//                 id: "1", type: "startCall", position: { x: 68, y: -245 },
//                 data: {
//                   name: "start call", prompt: "", greeting: assistant.greeting,
//                   greeting_type: "text", allow_interrupt: true, add_global_prompt: true,
//                   delayed_start: false, is_start: true, extraction_enabled: false,
//                   delayed_start_duration: 1.2, pre_call_fetch_mode: "always",
//                   pre_call_fetch_url: GLOBAL_LOOKUP_URL,
//                   tool_uuids: [], document_uuids: [], invalid: false
//                 },
//                 measured: { width: 400, height: 219 }, selected: false
//               },
//               {
//                 id: "2", type: "globalNode", position: { x: 61, y: -477 },
//                 data: {
//                   name: "Global Node", prompt: assistant.prompt, allow_interrupt: false,
//                   tool_uuids: [], invalid: false
//                 },
//                 measured: { width: 400, height: 219 }, selected: false
//               }
//             ],
//             edges: [],
//             viewport: { x: 465, y: 321, zoom: 0.23 }
//           }
//         };

//     if (!Array.isArray(payload.workflow_definition.nodes)) payload.workflow_definition.nodes = [];
//     if (!Array.isArray(payload.workflow_definition.edges)) payload.workflow_definition.edges = [];

//     // پاکسازی نودها و یال‌های قدیمی
//     payload.workflow_definition.nodes = payload.workflow_definition.nodes.filter(
//       (n: any) => !n.id.startsWith('node_')
//     );
//     payload.workflow_definition.edges = payload.workflow_definition.edges.filter(
//       (e: any) => 
//         !e.id?.startsWith('edge_') &&
//         !e.source?.startsWith('node_') && 
//         !e.target?.startsWith('node_')
//     );

//     const activeMcpNodes: string[] = [];
//     let routerPrompt = `\n# [دستورالعمل‌های ترنزیشن و انتقال تماس به دپارتمان‌ها]:\n`;
//     let globalDepartmentsAwareness = `\n# [دپارتمان‌ها و قابلیت‌های تخصصی موجود در سیستم]:\nتو به بخش‌های تخصصی زیر متصل هستی و در صورت نیاز مشتری می‌توانی گفتگو را به آن‌ها ارجاع دهی:\n`;

//     // =========================================================================
//     // ۱. بررسی و اتصال نودهای فعال افزونه‌ها
//     // =========================================================================
    
//     if (divarAddon) {
//       const dvConfig: any = DivarProvider.buildNode(divarAddon.config?.enabled_tools);
//       payload.workflow_definition.nodes.push(dvConfig.node);
//       activeMcpNodes.push("node_divar");
//       routerPrompt += `- ${dvConfig.routerSnippet}\n`;
//       globalDepartmentsAwareness += `${dvConfig.globalAwareness || '- بخش دیوار: آگهی‌های املاک، خودرو و کالا.'}\n`;
//     }

//     if (fidiboAddon) {
//       const fdConfig: any = FidiboProvider.buildNode(fidiboAddon.config?.enabled_tools);
//       payload.workflow_definition.nodes.push(fdConfig.node);
//       activeMcpNodes.push("node_fidibo");
//       routerPrompt += `- ${fdConfig.routerSnippet}\n`;
//       globalDepartmentsAwareness += `${fdConfig.globalAwareness || '- بخش فیدیبو: کتاب‌های صوتی، متنی و پادکست.'}\n`;
//     }

//     if (digikalaAddon) {
//       const dkConfig: any = DigikalaProvider.buildNode(digikalaAddon.config?.enabled_tools);
//       payload.workflow_definition.nodes.push(dkConfig.node);
//       activeMcpNodes.push("node_digikala");
//       routerPrompt += `- ${dkConfig.routerSnippet}\n`;
//       globalDepartmentsAwareness += `- بخش دیجی‌کالا: استعلام محصولات، نظرات و کالاهای دیجی‌کالا.\n`;
//     }

//     if (khanoumiAddon) {
//       const khConfig: any = KhanoumiProvider.buildNode(khanoumiAddon.config?.enabled_tools);
//       payload.workflow_definition.nodes.push(khConfig.node);
//       activeMcpNodes.push("node_khanoumi");
//       routerPrompt += `- ${khConfig.routerSnippet}\n`;
//       globalDepartmentsAwareness += `- بخش خانومی: مشاوره و خرید محصولات آرایشی و بهداشتی.\n`;
//     }

//     // =========================================================================
//     // ۲. ساخت یال‌های ارتباطی
//     // =========================================================================
//     activeMcpNodes.forEach(nodeId => {
//       payload.workflow_definition.edges.push({
//         id: `edge_1_to_${nodeId}`,
//         source: "1",
//         target: nodeId,
//         type: "custom",
//         animated: true,
//         data: { 
//           condition: `انتقال مستقیم تماس به بخش ${nodeId.replace('node_', '')}`, 
//           label: `go_to_${nodeId}`, 
//           transition_speech_type: "text",
//           invalid: false 
//         }
//       });
//     });

//     for (let i = 0; i < activeMcpNodes.length; i++) {
//       for (let j = 0; j < activeMcpNodes.length; j++) {
//         if (i !== j) {
//           const source = activeMcpNodes[i];
//           const target = activeMcpNodes[j];
          
//           payload.workflow_definition.edges.push({
//             id: `edge_${source}_to_${target}`,
//             source: source,
//             target: target,
//             type: "custom",
//             animated: true,
//             data: { 
//               condition: `اگر کاربر درخواست انتقال به بخش ${target.replace('node_', '')} داشت.`, 
//               label: `switch_${source}_${target}`, 
//               transition_speech: `بله حتماً، در حال انتقال به بخش مربوطه...`, 
//               transition_speech_type: "text",
//               invalid: false 
//             }
//           });
//         }
//       }
//     }

//     // =========================================================================
//     // ۳. تزریق دقیق پرامپت‌ها بر اساس وظیفه هر نود
//     // =========================================================================
    
//     // الف) نود استارت: فقط وظیفه احوالپرسی اولیه + دستورات روتینگ
// const startNode = payload.workflow_definition.nodes.find((n: any) => n.type === 'startCall' || n.id === '1');
//     if (startNode) {
//       // 🌟 احوالپرسی هوشمند دو شاخه (با نام / بدون نام)
//       const baseStartPrompt = `
// - فقط و فقط یک بار در اولین جمله مکالمه نام او ({{caller_name}}) را بگو. از تکرار نام در وسط جملات جداً خودداری کن.
// - به خلاصه تماس قبلی او ({{last_interaction}}) دقت کن. اگر دفعه پیش سفارشی داده یا کاری کرده، در حد یک جمله کوتاه و صمیمی به آن اشاره کن تا بداند او را به یاد داری (مثلاً: "امیدوارم از سفارش قبلی‌تون راضی بوده باشید").`;

//       startNode.data.prompt = activeMcpNodes.length > 0 
//         ? `${baseStartPrompt}\n\n${routerPrompt}` 
//         : baseStartPrompt;

//       startNode.data.greeting = assistant.greeting;
//       startNode.data.tool_uuids = activeToolUuids;
//       startNode.data.document_uuids = docUuids;
//       startNode.data.pre_call_fetch_url = GLOBAL_LOOKUP_URL;
//       startNode.data.pre_call_fetch_mode = "always";
//     }

//     // ب) نود گلوبال: پرامپت کاربر + ابزارهای پیش‌فرض + «درک عمومی از دپارتمان‌ها»
//     const globalNode = payload.workflow_definition.nodes.find((n: any) => n.type === 'globalNode' || n.id === '2');
//     if (globalNode) {
//       const SYSTEM_SEPARATOR = "\n\n### --- EMA_SYSTEM_PROMPT --- ###\n\n";
//       const cleanUserPrompt = (assistant.prompt || '').trim();
      
//       const departmentsText = activeMcpNodes.length > 0 ? `\n\n${globalDepartmentsAwareness}` : "";
//       const fullSystemPrompt = `${systemToolPrompt}${departmentsText}`;

//       globalNode.data.prompt = `${cleanUserPrompt}${SYSTEM_SEPARATOR}[قوانین سیستمی و ابزارها]:\n${fullSystemPrompt}`;
//       globalNode.data.tool_uuids = activeToolUuids;
//     }

//     return payload;
//   }
// }








// backend/src/modules/assistants/dograh.compiler.workflow.ts

import {
  DigikalaProvider,
  KhanoumiProvider,
  FidiboProvider,
  DivarProvider,
} from './providers';

export class DograhCompilerWorkflow {
  static buildWorkflowPayload(params: {
    assistant: any;
    existingWorkflow: any;
    systemToolPrompt: string;
    activeToolUuids: string[];
    docUuids: string[];
  }): any {
    const { assistant, existingWorkflow, systemToolPrompt, activeToolUuids, docUuids } = params;

    const digikalaAddon = assistant.addons?.find(
      (a: any) => a.addonSlug === 'digikala' && a.status === 'ACTIVE'
    );
    const khanoumiAddon = assistant.addons?.find(
      (a: any) => a.addonSlug === 'khanoumi' && a.status === 'ACTIVE'
    );
    const fidiboAddon = assistant.addons?.find(
      (a: any) => a.addonSlug === 'fidibo' && a.status === 'ACTIVE'
    );
    const divarAddon = assistant.addons?.find(
      (a: any) => a.addonSlug === 'divar' && a.status === 'ACTIVE'
    );

    const ASSISTANT_LOOKUP_URL = `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${assistant.id}`;

    const payload =
      existingWorkflow && Array.isArray(existingWorkflow.workflow_definition?.nodes)
        ? existingWorkflow
        : {
            name: `${assistant.name} - ${assistant.user.phoneNumber}`,
            workflow_definition: {
              nodes: [
                {
                  id: '1',
                  type: 'startCall',
                  position: { x: 68, y: -245 },
                  data: {
                    name: 'start call',
                    prompt: '',
                    greeting: assistant.greeting,
                    greeting_type: 'text',
                    allow_interrupt: true,
                    add_global_prompt: true,
                    delayed_start: false,
                    is_start: true,
                    extraction_enabled: false,
                    delayed_start_duration: 1.2,
                    pre_call_fetch_mode: 'always',
                    pre_call_fetch_url: ASSISTANT_LOOKUP_URL,
                    tool_uuids: [],
                    document_uuids: [],
                    invalid: false,
                  },
                  measured: { width: 400, height: 219 },
                  selected: false,
                },
                {
                  id: '2',
                  type: 'globalNode',
                  position: { x: 61, y: -477 },
                  data: {
                    name: 'Global Node',
                    prompt: assistant.prompt,
                    allow_interrupt: false,
                    tool_uuids: [],
                    invalid: false,
                  },
                  measured: { width: 400, height: 219 },
                  selected: false,
                },
              ],
              edges: [],
              viewport: { x: 465, y: 321, zoom: 0.23 },
            },
          };

    if (!Array.isArray(payload.workflow_definition.nodes)) {
      payload.workflow_definition.nodes = [];
    }
    if (!Array.isArray(payload.workflow_definition.edges)) {
      payload.workflow_definition.edges = [];
    }

    payload.workflow_definition.nodes = payload.workflow_definition.nodes.filter(
      (n: any) => !n.id.startsWith('node_')
    );
    payload.workflow_definition.edges = payload.workflow_definition.edges.filter(
      (e: any) =>
        !e.id?.startsWith('edge_') &&
        !e.source?.startsWith('node_') &&
        !e.target?.startsWith('node_')
    );

    const activeMcpNodes: string[] = [];
    let routerPrompt = `\n# [دستورالعمل‌های ترنزیشن و انتقال تماس به دپارتمان‌ها]:\n`;
    let globalDepartmentsAwareness = `\n# [دپارتمان‌ها و قابلیت‌های تخصصی موجود در سیستم]:\nتو به بخش‌های تخصصی زیر متصل هستی و در صورت نیاز مشتری می‌توانی گفتگو را به آن‌ها ارجاع دهی:\n`;

    if (divarAddon) {
      const dvConfig: any = DivarProvider.buildNode(divarAddon.config?.enabled_tools);
      payload.workflow_definition.nodes.push(dvConfig.node);
      activeMcpNodes.push('node_divar');
      routerPrompt += `- ${dvConfig.routerSnippet}\n`;
      globalDepartmentsAwareness += `${dvConfig.globalAwareness || '- بخش دیوار: آگهی‌های املاک، خودرو و کالا.'}\n`;
    }

    if (fidiboAddon) {
      const fdConfig: any = FidiboProvider.buildNode(fidiboAddon.config?.enabled_tools);
      payload.workflow_definition.nodes.push(fdConfig.node);
      activeMcpNodes.push('node_fidibo');
      routerPrompt += `- ${fdConfig.routerSnippet}\n`;
      globalDepartmentsAwareness += `${fdConfig.globalAwareness || '- بخش فیدیبو: کتاب‌های صوتی، متنی و پادکست.'}\n`;
    }

    if (digikalaAddon) {
      const dkConfig: any = DigikalaProvider.buildNode(digikalaAddon.config?.enabled_tools);
      payload.workflow_definition.nodes.push(dkConfig.node);
      activeMcpNodes.push('node_digikala');
      routerPrompt += `- ${dkConfig.routerSnippet}\n`;
      globalDepartmentsAwareness += `- بخش دیجی‌کالا: استعلام محصولات، نظرات و کالاهای دیجی‌کالا.\n`;
    }

    if (khanoumiAddon) {
      const khConfig: any = KhanoumiProvider.buildNode(khanoumiAddon.config?.enabled_tools);
      payload.workflow_definition.nodes.push(khConfig.node);
      activeMcpNodes.push('node_khanoumi');
      routerPrompt += `- ${khConfig.routerSnippet}\n`;
      globalDepartmentsAwareness += `- بخش خانومی: مشاوره و خرید محصولات آرایشی و بهداشتی.\n`;
    }

    activeMcpNodes.forEach(nodeId => {
      payload.workflow_definition.edges.push({
        id: `edge_1_to_${nodeId}`,
        source: '1',
        target: nodeId,
        type: 'custom',
        animated: true,
        data: {
          condition: `انتقال مستقیم تماس به بخش ${nodeId.replace('node_', '')}`,
          label: `go_to_${nodeId}`,
          transition_speech_type: 'text',
          invalid: false,
        },
      });
    });

    for (let i = 0; i < activeMcpNodes.length; i++) {
      for (let j = 0; j < activeMcpNodes.length; j++) {
        if (i !== j) {
          const source = activeMcpNodes[i];
          const target = activeMcpNodes[j];

          payload.workflow_definition.edges.push({
            id: `edge_${source}_to_${target}`,
            source,
            target,
            type: 'custom',
            animated: true,
            data: {
              condition: `اگر کاربر درخواست انتقال به بخش ${target.replace('node_', '')} داشت.`,
              label: `switch_${source}_${target}`,
              transition_speech: `بله حتماً، در حال انتقال به بخش مربوطه...`,
              transition_speech_type: 'text',
              invalid: false,
            },
          });
        }
      }
    }

    const startNode = payload.workflow_definition.nodes.find(
      (n: any) => n.type === 'startCall' || n.id === '1'
    );
    if (startNode) {
const baseStartPrompt = `
- اگر {{is_owner}} برابر 'true' است، تماس‌گیرنده رئیس و صاحب اصلی توست! بلافاصله در اولین پاسخ با نام او ({{caller_name}}) گرم و محترمانه خوشامد بگو و نشان بده او را می‌شناسی.
- در غیر این صورت (مشتری عادی): اگر {{is_known}} برابر 'true' است، فقط یک بار در اولین جمله مکالمه نام او ({{caller_name}}) را بگو؛ اگر 'false' است با احترام نامش را بپرس.
- به خلاصه تماس قبلی او ({{last_interaction}}) دقت کن و در حد یک جمله کوتاه به آن اشاره کن.`;

      startNode.data.prompt =
        activeMcpNodes.length > 0 ? `${baseStartPrompt}\n\n${routerPrompt}` : baseStartPrompt;

      startNode.data.greeting = assistant.greeting;
      startNode.data.tool_uuids = activeToolUuids;
      startNode.data.document_uuids = docUuids;
      startNode.data.pre_call_fetch_url = ASSISTANT_LOOKUP_URL;
      startNode.data.pre_call_fetch_mode = 'always';
    }

    const globalNode = payload.workflow_definition.nodes.find(
      (n: any) => n.type === 'globalNode' || n.id === '2'
    );
    if (globalNode) {
      const SYSTEM_SEPARATOR = '\n\n### --- EMA_SYSTEM_PROMPT --- ###\n\n';
      const cleanUserPrompt = (assistant.prompt || '').trim();

      const departmentsText =
        activeMcpNodes.length > 0 ? `\n\n${globalDepartmentsAwareness}` : '';
      const fullSystemPrompt = `${systemToolPrompt}${departmentsText}`;

      globalNode.data.prompt = `${cleanUserPrompt}${SYSTEM_SEPARATOR}[قوانین سیستمی و ابزارها]:\n${fullSystemPrompt}`;
      globalNode.data.tool_uuids = activeToolUuids;
    }

    return payload;
  }
}