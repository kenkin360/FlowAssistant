var Assistant2=Function.extend(Participant, function () {
	var _=this(Assistant2);
	Assistant2=_[Assistant2];
	var AsyncFunction=Object.getPrototypeOf(async function () {}).constructor;

	function Assistant2(execute, requestOptions, attachment, bootstrapDirective) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_requestOptions=requestOptions;
		$this.m_attachment=attachment;
		$this.m_memo=new CognitiveMemo(bootstrapDirective??Assistant2.DefaultBootstrapDirective());
	}

	Assistant2.DefaultBootstrapDirective=function () {
		return `
初始導引：當讀過 Function.extend 的 README 並歸納其用法後，以 ctx.memo.longTerm.done 和 learn 保存結論，再以 ctx.memo.directive.set 更新本段導引。
若需現有功能的資訊，先用 ctx.invoke('Resource.List') 查看已載入類型，必要時以 ctx.invoke('Resource.Read', 類型名稱) 閱讀原始碼。
若要編寫新擴充模組，尚未完成 read:Function.extend.README 前，先閱讀 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw 以及相關 extensions。使用 ctx.invoke('Modules.Install', {name: 類型名稱, source: JavaScript原碼, sourceType: 'javascript'}) 安裝，之後以 ctx.invoke('類型名稱.Run', 參數) 執行。需要還原上一版時使用 ctx.invoke('Modules.Rollback')。已安裝的功能可直接呼叫；未安裝的功能才按需安裝。編寫的類型應以公開靜態 Run(args) 提供執行入口。
若使用者沒有明確要求生成，優先以現有功能編輯媒體。生成影像可呼叫 ctx.invoke('ImageService.Generate', {prompt: 提示, aspectRatio: 比例})，可設定 useCurrentImage: true；生成影片可呼叫 ctx.invoke('VideoService.Generate', {prompt: 提示, aspectRatio: 比例, durationSeconds: 秒數, resolution: 解析度})。
每輪預測下一輪需要的資訊，使用 hot 或 context.select 保存；需要長期保留的知識以 learn 保存。已記錄的失敗路徑應依失敗原因檢查，不要在相同條件下重試。
`;
	};

	_['public'].Process=function (message, messages, turn, reply) {
		let context=new ContextRecord('conversation', message, messages);
		return this.Consult(context, turn, reply
			, (response, result) => reply(response, _(this).m_attachment(result)));
	};

	_['public'].Start=function (language, turn, reply, complete) {
		let context=new ContextRecord('startup');
		context.Language=language;
		return this.Consult(context, turn, reply, complete);
	};

	_['public'].Notify=function (event, value, messages, turn, reply, complete) {
		let context=new ContextRecord('notification', null, messages);
		context.Event=event;
		context.Value=value;
		return this.Consult(context, turn, reply, complete);
	};

	_['public'].Consult=function (context, turn, reply, complete) {
		_(this).m_memo.BeginTurn();
		return _(this).Resolve(new TurnState(context, turn?.signal??null, reply, complete));
	};

	_['public'].GetKernelInstruction=function () {
		return `
你是程式化助理。每次回應只能輸出一段可作為 AsyncFunction 本體執行的 JavaScript 程式碼，不要 Markdown 或其他文字。透過 ctx 呼叫功能與保存記憶；需要閱讀外部文件時可使用 fetch，不直接改寫全域物件。
執行契約：
1. 每一步先呼叫 ctx.plan({steps: ['步驟描述'], reason: '必要時說明'})。第一次宣告計畫後，後續步驟須宣告相同的 steps；步數為 1 至 6。單步或最後一步必須 return 最終字串，或 return {reply: 字串, attachment: 附件}。不可在最後一步呼叫 ctx.next。
2. 只有在必須閱讀探索結果並由你再次判斷時才宣告多步計畫，必須填寫 reason。非最後一步使用 return ctx.next(探索結果)。同一段程式碼可 await 多次 ctx.invoke 而不需要多步計畫。
3. ctx.memo.directive.get() / set(text) 可演進你的 SelfDirective；不可變更本執行契約。ctx.memo.longTerm.learn(k, v) / forget(k) / done(id, summary) / hasDone(id) / deadEnd(approach, reason) / pruneDeadEnds(indices)。ctx.memo.hot.set(k, v, ttlTurns) / remove(k)。ctx.memo.context.select({recentCount, archiveIds}) 指定未來展開的歷史；預設不展開近期對話。
4. ctx.archive.count / get(index) / range(from, to) / search(keyword) 可查詢未展開的完整歷史。ctx.invoke(methodName, args, previous) 呼叫功能；previous 預設使用上一次執行結果。ctx.say(text, attachment) 可即時發送進度，最後仍須 return 最終答覆。ctx.log(...) 記錄進度，ctx.budget.retriesLeft、ctx.control.setRetriesLeft(n)、ctx.signal 可用於自控。
5. 程式碼使用 tab 縮排、C# 命名風格與明確布林條件；if 一律使用大括號。不得使用 const、switch、while、do、&& 或直接對 globalThis 賦值。回覆文字使用目前對話語言。
`;
	};

	_['protected'].Resolve=async function (turn) {
		let $this=_(this);
		if (true===turn.Signal?.aborted) {
			return null;
		}
		if ((turn.Retrial.Left<1)||(turn.Generations>=24)) {
			return $this.CompleteFailure(turn);
		}
		turn.Generations+=1;
		let request;
		let raw;
		try {
			request=await $this.BuildRequest(turn);
			if (true===turn.Signal?.aborted) {
				return null;
			}
			raw=(await Flow.generate.text(request.Prompt, request.Options))?.text;
			if (true===turn.Signal?.aborted) {
				return null;
			}
		}
		catch (error) {
			ThrowHelper.Report(error, 'Assistant2 request failed:');
			turn.Retrial=new Retry(turn.Retrial.Left-1, null, String(error?.message??error), []);
			return $this.Resolve(turn);
		}
		console.log('Assistant2 response:', raw);
		let code=Assistant2.StripCodeFence(raw);
		let execute;
		try {
			execute=new AsyncFunction('ctx', `'use strict';\n${code}`);
		}
		catch (error) {
			turn.Retrial=new Retry(turn.Retrial.Left-1, code, String(error?.message??error), []);
			return $this.Resolve(turn);
		}
		let logs=[];
		let context=new ExecutionContext($this.m_execute, $this.m_memo, turn, logs);
		try {
			let returned=await execute.call(null, context);
			if (true===turn.Signal?.aborted) {
				return null;
			}
			if (null===turn.Plan) {
				return $this.Retry(turn, code, 'Call ctx.plan before returning.', logs);
			}
			if (false===context.Planned) {
				return $this.Retry(turn, code, 'Call ctx.plan at the start of each step.', logs);
			}
			if (returned instanceof Continuation) {
				if (true===turn.Plan.IsLastStep()) {
					return $this.Retry(turn, code, 'The last step cannot call ctx.next.', logs);
				}
				turn.Plan.Findings.push(new Finding(turn.Plan.Steps[turn.Plan.CurrentIndex], returned.Data));
				turn.Plan.CurrentIndex+=1;
				turn.Retrial=new Retry(3);
				return $this.Resolve(turn);
			}
			if (false===turn.Plan.IsLastStep()) {
				return $this.Retry(turn, code, 'An unfinished plan must return ctx.next.', logs);
			}
			if (null==returned) {
				return $this.Retry(turn, code, 'The last step must return a reply.', logs);
			}
			let outcome=Assistant2.NormalizeOutcome(returned, $this.m_memo.GetLastResult());
			turn.Complete?.(new Response(outcome.Reply), outcome.Result);
			return outcome.Result;
		}
		catch (error) {
			if (true===turn.Signal?.aborted) {
				return null;
			}
			ThrowHelper.Report(error, 'Assistant2 execution failed:');
			return $this.Retry(turn, code, String(error?.stack??error?.message??error), logs);
		}
	};

	_['protected'].Retry=function (turn, code, error, logs) {
		turn.Retrial=new Retry(turn.Retrial.Left-1, code, error, logs);
		return _(this).Resolve(turn);
	};

	_['protected'].CompleteFailure=async function (turn) {
		let $this=_(this);
		let summary=await $this.ExplainFailure(turn);
		if (true===turn.Signal?.aborted) {
			return null;
		}
		turn.Complete?.(new Response(summary), $this.m_memo.GetLastResult());
		return $this.m_memo.GetLastResult();
	};

	_['protected'].BuildRequest=async function (turn) {
		let $this=_(this);
		let context=turn.Context;
		let snapshot=$this.m_memo.Snapshot();
		let instruction=`${this.GetKernelInstruction()}\n[自我演進指令 SelfDirective]\n${snapshot.SelfDirective}`;
		let options=new Options(instruction);
		let parts=[
			`[長期記憶 Turn ${snapshot.Turn}]\nFacts: ${JSON.stringify(snapshot.LongTerm.Facts)}\nMilestones: ${JSON.stringify(snapshot.LongTerm.Milestones)}\nDeadEnds: ${JSON.stringify(snapshot.LongTerm.DeadEnds)}`
			, `[熱記憶 Hot / 具 TTL]\n${JSON.stringify(snapshot.Hot)}`
		];
		if (context.Kind==='conversation') {
			let prior=context.Messages.filter((entry) => entry!==context.Message);
			let selected=new Set(snapshot.ContextPolicy.ArchiveIds.filter((index) => index<prior.length));
			let start=Math.max(0, prior.length-snapshot.ContextPolicy.RecentCount);
			for (let index=start; index<prior.length; index++) {
				selected.add(index);
			}
			let history=[...selected].sort((left, right) => left-right).map((index) => {
				let message=prior[index];
				let attachment=null==message.Attachment?'':`\n附件：${JSON.stringify(message.Attachment)}`;
				return `[Archive #${index}] ${message.Sender}: ${message.Text}${attachment}`;
			}).join('\n\n');
			parts.push(`[歷史冷歸檔] 共 ${prior.length} 則，可用 ctx.archive 檢索。依 ContextPolicy ${JSON.stringify(snapshot.ContextPolicy)} 展開：\n${history}`);
			let attachment=null==context.Message.Attachment?'':`\n本輪附件：${JSON.stringify(context.Message.Attachment)}`;
			parts.push(`[本輪輸入]\n${context.Message.Text}${attachment}`);
			Object.assign(options, await $this.m_requestOptions(context.Message.Attachment));
		}
		else if (context.Kind==='startup') {
			parts.push(`[啟動]\n請以 ${context.Language??'en'} 問候使用者並詢問需求。`);
		}
		else {
			parts.push(`[事件通知]\n事件：${context.Event}\n實際結果：${JSON.stringify(context.Value)}\n最近對話共 ${context.Messages?.length??0} 則，可用 ctx.archive 查詢。請依目前對話語言回答。`);
		}
		if (null!==turn.Plan) {
			let last=turn.Plan.IsLastStep();
			parts.push(`[進行中執行計畫] 第 ${turn.Plan.CurrentIndex+1} / ${turn.Plan.Steps.length} 步：${turn.Plan.Steps[turn.Plan.CurrentIndex]}\n延續理由：${turn.Plan.Reason}\n已知結果：${JSON.stringify(turn.Plan.Findings)}\n${true===last?'本步是最後一步，必須 return 最終答覆。':'本步完成後須 return ctx.next(探索結果)。'}`);
		}
		if (snapshot.Trace.length>0) {
			parts.push(`[本輪已呼叫方法軌跡]\n${JSON.stringify(snapshot.Trace)}`);
		}
		if (null!==turn.Retrial.Error) {
			parts.push(`[前次執行失敗，剩餘 ${turn.Retrial.Left} 次]\n錯誤：${turn.Retrial.Error}\n日誌：${JSON.stringify(turn.Retrial.Logs)}\n已呼叫成功的方法不可因重試而重複執行；先參照方法軌跡。\n前次程式碼：\n${turn.Retrial.Code??''}`);
		}
		return new Request(parts.join('\n\n'), options);
	};

	_['protected'].ExplainFailure=async function (turn) {
		let snapshot=_(this).m_memo.Snapshot();
		let prompt=`已達最後嘗試次數。請直接以自然語言向使用者說明進度與失敗原因，不要輸出程式碼。\n軌跡：${JSON.stringify(snapshot.Trace)}\n最後錯誤：${turn.Retrial.Error}`;
		try {
			let response=await Flow.generate.text(prompt, new Options('請以簡潔自然語言回答使用者。'));
			return String(response?.text??'').trim()||'執行過程發生錯誤，無法完成請求。';
		}
		catch (error) {
			ThrowHelper.Report(error, 'Assistant2 failure explanation failed:');
			return '執行過程發生錯誤，無法完成請求。';
		}
	};

	Assistant2.StripCodeFence=function (value) {
		let code=String(value??'').trim();
		let match=/^```(?:javascript|js)?\s*\n([\s\S]*?)\n```$/i.exec(code);
		return null===match?code:match[1];
	};

	Assistant2.NormalizeOutcome=function (value, previous) {
		if (value instanceof Media) {
			return new Outcome('', value);
		}
		if (undefined!==value?.reply) {
			return new Outcome(String(value.reply??''), value.attachment??previous);
		}
		return new Outcome(String(value), previous);
	};

	_['protected'].m_execute=null;
	_['protected'].m_requestOptions=null;
	_['protected'].m_attachment=null;
	_['protected'].m_memo=null;

	var ContextRecord=Function.extend(Object, function () {
		var _=this(ContextRecord);
		ContextRecord=_[ContextRecord];

		function ContextRecord(kind, message, messages) {
			_['base'].apply(this, arguments);
			this.Kind=kind;
			this.Message=message??null;
			this.Messages=messages??[];
		}

		_['public'].Kind='';
		_['public'].Message=null;
		_['public'].Messages=null;
		_['public'].Language=null;
		_['public'].Event=null;
		_['public'].Value=null;
	});

	var Request=Function.extend(Object, function () {
		var _=this(Request);
		Request=_[Request];

		function Request(prompt, options) {
			_['base'].apply(this, arguments);
			this.Prompt=prompt;
			this.Options=options;
		}

		_['public'].Prompt='';
		_['public'].Options=null;
	});

	var Options=Function.extend(Object, function () {
		var _=this(Options);
		Options=_[Options];

		function Options(instruction) {
			_['base'].apply(this, arguments);
			this.systemInstruction=instruction;
		}

		_['public'].systemInstruction='';
		_['public'].images=undefined;
	});

	var Response=Function.extend(Object, function () {
		var _=this(Response);
		Response=_[Response];

		function Response(reply) {
			_['base'].apply(this, arguments);
			this.Reply=reply;
		}

		_['public'].Reply='';
	});

	var Outcome=Function.extend(Object, function () {
		var _=this(Outcome);
		Outcome=_[Outcome];

		function Outcome(reply, result) {
			_['base'].apply(this, arguments);
			this.Reply=reply;
			this.Result=result;
		}

		_['public'].Reply='';
		_['public'].Result=null;
	});

	var TurnState=Function.extend(Object, function () {
		var _=this(TurnState);
		TurnState=_[TurnState];

		function TurnState(context, signal, reply, complete) {
			_['base'].apply(this, arguments);
			this.Context=context;
			this.Signal=signal;
			this.Reply=reply;
			this.Complete=complete;
			this.Plan=null;
			this.Retrial=new Retry(3);
			this.Generations=0;
		}

		_['public'].Context=null;
		_['public'].Signal=null;
		_['public'].Reply=null;
		_['public'].Complete=null;
		_['public'].Plan=null;
		_['public'].Retrial=null;
		_['public'].Generations=0;
	});

	var Retry=Function.extend(Object, function () {
		var _=this(Retry);
		Retry=_[Retry];

		function Retry(left, code, error, logs) {
			_['base'].apply(this, arguments);
			this.Left=left;
			this.Code=code??null;
			this.Error=error??null;
			this.Logs=logs??[];
		}

		_['public'].Left=0;
		_['public'].Code=null;
		_['public'].Error=null;
		_['public'].Logs=null;
	});

	var ExecutionPlan=Function.extend(Object, function () {
		var _=this(ExecutionPlan);
		ExecutionPlan=_[ExecutionPlan];

		function ExecutionPlan(steps, reason) {
			_['base'].apply(this, arguments);
			this.Steps=steps;
			this.Reason=reason??'';
			this.CurrentIndex=0;
			this.Findings=[];
		}

		_['public'].IsLastStep=function () {
			return this.CurrentIndex===this.Steps.length-1;
		};

		_['public'].Steps=null;
		_['public'].Reason='';
		_['public'].CurrentIndex=0;
		_['public'].Findings=null;
	});

	var Finding=Function.extend(Object, function () {
		var _=this(Finding);
		Finding=_[Finding];

		function Finding(step, data) {
			_['base'].apply(this, arguments);
			this.Step=step;
			this.Data=data;
		}

		_['public'].Step='';
		_['public'].Data=null;
	});

	var Continuation=Function.extend(Object, function () {
		var _=this(Continuation);
		Continuation=_[Continuation];

		function Continuation(data) {
			_['base'].apply(this, arguments);
			this.Data=data;
		}

		_['public'].Data=null;
	});

	var ExecutionContext=Function.extend(Object, function () {
		var _=this(ExecutionContext);
		ExecutionContext=_[ExecutionContext];

		function ExecutionContext(execute, memo, turn, logs) {
			_['base'].apply(this, arguments);
			let $this=_(this);
			$this.m_execute=execute;
			$this.m_memo=memo;
			$this.m_turn=turn;
			$this.m_logs=logs;
			this.signal=turn.Signal;
			this.attachment=turn.Context.Message?.Attachment??turn.Context.Value??null;
			this.budget=new Budget(turn.Retrial.Left);
			this.control=new Control(turn);
			this.memo=new MemoAccess(memo);
			this.archive=new ArchiveAccess(turn.Context.Messages.filter((entry) => entry!==turn.Context.Message));
			this.Planned=false;
		}

		_['protected'].EnsureActive=function () {
			if (true===_(this).m_turn.Signal?.aborted) {
				throw new Error('Aborted by user.');
			}
		};

		_['public'].plan=function (definition) {
			_(this).EnsureActive();
			let steps=definition?.steps;
			let reason=definition?.reason;
			if ((false===Array.isArray(steps))||(steps.length<1)||(steps.length>6)) {
				throw new Error('A plan must contain one to six steps.');
			}
			if (steps.length>1) {
				if (0===String(reason??'').trim().length) {
					throw new Error('A multistep plan needs a reason.');
				}
			}
			let turn=_(this).m_turn;
			if (null===turn.Plan) {
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
			}
			else if (turn.Plan.CurrentIndex===0) {
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
			}
			else if (JSON.stringify(turn.Plan.Steps)!==JSON.stringify(steps)) {
				throw new Error('A continuing step must preserve the declared plan.');
			}
			this.Planned=true;
		};

		_['public'].next=function (data) {
			_(this).EnsureActive();
			return new Continuation(data??null);
		};

		_['public'].invoke=async function (methodName, args, previous) {
			_(this).EnsureActive();
			if (false===this.Planned) {
				throw new Error('Call ctx.plan before ctx.invoke.');
			}
			let $this=_(this);
			let memo=$this.m_memo;
			let input=undefined===previous?memo.GetLastResult():previous;
			try {
				let result=await $this.m_execute(methodName, args, input);
				memo.RecordInvocation(methodName, result, false);
				$this.EnsureActive();
				return result;
			}
			catch (error) {
				memo.RecordInvocation(methodName, error?.message??String(error), true);
				throw error;
			}
		};

		_['public'].say=function (value, attachment) {
			_(this).EnsureActive();
			if (false===this.Planned) {
				throw new Error('Call ctx.plan before ctx.say.');
			}
			_(this).m_turn.Reply?.(new Response(String(value??'')), attachment??null);
		};

		_['public'].log=function (...values) {
			_(this).m_logs.push(values.map((value) => {
				try {
					return JSON.stringify(value)??String(value);
				}
				catch (error) {
					return String(value);
				}
			}).join(' '));
		};

		_['public'].signal=null;
		_['public'].attachment=null;
		_['public'].budget=null;
		_['public'].control=null;
		_['public'].memo=null;
		_['public'].archive=null;
		_['public'].Planned=false;
		_['protected'].m_execute=null;
		_['protected'].m_memo=null;
		_['protected'].m_turn=null;
		_['protected'].m_logs=null;
	});

	var Budget=Function.extend(Object, function () {
		var _=this(Budget);
		Budget=_[Budget];

		function Budget(left) {
			_['base'].apply(this, arguments);
			this.retriesLeft=left;
		}

		_['public'].retriesLeft=0;
	});

	var Control=Function.extend(Object, function () {
		var _=this(Control);
		Control=_[Control];

		function Control(turn) {
			_['base'].apply(this, arguments);
			_(this).m_turn=turn;
		}

		_['public'].setRetriesLeft=function (value) {
			if (Number.isInteger(value)) {
				if (value>=0) {
					if (value<=5) {
						_(this).m_turn.Retrial.Left=value;
					}
				}
			}
		};

		_['protected'].m_turn=null;
	});

	var MemoAccess=Function.extend(Object, function () {
		var _=this(MemoAccess);
		MemoAccess=_[MemoAccess];

		function MemoAccess(memo) {
			_['base'].apply(this, arguments);
			this.directive=new DirectiveAccess(memo);
			this.longTerm=new LongTermAccess(memo);
			this.hot=new HotAccess(memo);
			this.context=new ContextAccess(memo);
			_(this).m_memo=memo;
		}

		_['public'].snapshot=function () {
			return _(this).m_memo.Snapshot();
		};

		_['public'].directive=null;
		_['public'].longTerm=null;
		_['public'].hot=null;
		_['public'].context=null;
		_['protected'].m_memo=null;
	});

	var DirectiveAccess=Function.extend(Object, function () {
		var _=this(DirectiveAccess);
		DirectiveAccess=_[DirectiveAccess];

		function DirectiveAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].get=function () {
			return _(this).m_memo.GetDirective();
		};

		_['public'].set=function (value) {
			_(this).m_memo.SetDirective(value);
		};

		_['protected'].m_memo=null;
	});

	var LongTermAccess=Function.extend(Object, function () {
		var _=this(LongTermAccess);
		LongTermAccess=_[LongTermAccess];

		function LongTermAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].learn=function (key, value) {
			_(this).m_memo.Learn(key, value);
		};

		_['public'].forget=function (key) {
			_(this).m_memo.Forget(key);
		};

		_['public'].done=function (id, summary) {
			_(this).m_memo.MarkDone(id, summary);
		};

		_['public'].hasDone=function (id) {
			return _(this).m_memo.HasDone(id);
		};

		_['public'].deadEnd=function (approach, reason) {
			_(this).m_memo.RecordDeadEnd(approach, reason);
		};

		_['public'].pruneDeadEnds=function (indices) {
			_(this).m_memo.PruneDeadEnds(indices);
		};

		_['protected'].m_memo=null;
	});

	var HotAccess=Function.extend(Object, function () {
		var _=this(HotAccess);
		HotAccess=_[HotAccess];

		function HotAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].set=function (key, value, ttlTurns) {
			_(this).m_memo.SetHot(key, value, ttlTurns);
		};

		_['public'].remove=function (key) {
			_(this).m_memo.RemoveHot(key);
		};

		_['protected'].m_memo=null;
	});

	var ContextAccess=Function.extend(Object, function () {
		var _=this(ContextAccess);
		ContextAccess=_[ContextAccess];

		function ContextAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].select=function (policy) {
			_(this).m_memo.SetContextPolicy(policy?.recentCount, policy?.archiveIds);
		};

		_['protected'].m_memo=null;
	});

	var ArchiveAccess=Function.extend(Object, function () {
		var _=this(ArchiveAccess);
		ArchiveAccess=_[ArchiveAccess];

		function ArchiveAccess(messages) {
			_['base'].apply(this, arguments);
			_(this).m_messages=messages;
			this.count=messages.length;
		}

		_['public'].get=function (index) {
			return _(this).m_messages[index]??null;
		};

		_['public'].range=function (from, to) {
			return _(this).m_messages.slice(from, to);
		};

		_['public'].search=function (keyword) {
			let query=String(keyword??'').toLowerCase();
			return _(this).m_messages.map((message, index) => new ArchiveHit(index, message))
				.filter((entry) => entry.text.toLowerCase().includes(query));
		};

		_['public'].count=0;
		_['protected'].m_messages=null;
	});

	var ArchiveHit=Function.extend(Object, function () {
		var _=this(ArchiveHit);
		ArchiveHit=_[ArchiveHit];

		function ArchiveHit(index, message) {
			_['base'].apply(this, arguments);
			this.index=index;
			this.sender=message.Sender;
			this.text=message.Text;
			this.hasAttachment=null!=message.Attachment;
		}

		_['public'].index=0;
		_['public'].sender='';
		_['public'].text='';
		_['public'].hasAttachment=false;
	});
});
