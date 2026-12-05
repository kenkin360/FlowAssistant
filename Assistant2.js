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
我在閱讀 Function.extend.js 的 README 並歸納用法後，以 ctx.memo.longTerm.done 和 learn 保存結論，再以 ctx.memo.directive.set 精煉這段導引。
我需要瞭解現有功能時，以 ctx.invoke('Resource.List') 查看已載入類型，並視需要以 ctx.invoke('Resource.Read', 類型名稱) 閱讀原始碼。
我編寫新擴充模組時，先確認 read:Function.extend.README 里程碑；需要閱讀時，我參考 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw 和相關 extensions。我以 ctx.invoke('Modules.Install', {name: 類型名稱, source: JavaScript原碼, sourceType: 'javascript'}) 安裝，再以 ctx.invoke('類型名稱.Run', 參數) 執行；需要還原上一版時，我使用 ctx.invoke('Modules.Rollback')。我直接呼叫已安裝的功能，按需安裝其他功能，並以公開靜態 Run(args) 作為新類型的執行入口。
我優先以現有功能編輯媒體；當外部回應要求生成或需要生成素材時，我以 ctx.invoke('ImageService.Generate', {prompt: 提示, aspectRatio: 比例}) 生成影像，並視需要設定 useCurrentImage: true；我以 ctx.invoke('VideoService.Generate', {prompt: 提示, aspectRatio: 比例, durationSeconds: 秒數, resolution: 解析度}) 生成影片。
我每輪預測下輪所需資訊，以 hot 或 context.select 保存，以 learn 保存長期知識。我參考已記錄的失敗原因調整後續作法。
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
我每次回應一段可作為 AsyncFunction 本體執行的 JavaScript 程式碼。我透過 ctx 呼叫功能與保存記憶；閱讀外部文件時，我可以使用 fetch。
我遵循以下執行契約：
1. 我在每一步開頭呼叫 ctx.plan({steps: ['步驟描述'], reason: '必要時說明'})。我第一次宣告 1 至 6 步的計畫，後續步驟沿用相同的 steps。我在單步或最後一步 return 最終字串，或 return {reply: 字串, attachment: 附件}。
2. 我需要閱讀探索結果並再次判斷時，宣告填有 reason 的多步計畫。我在前面的步驟使用 return ctx.next(探索結果)；同一段程式碼可 await 多次 ctx.invoke。
3. 我以 ctx.memo.directive.get() / set(text) 演進第一人稱的 SelfDirective，並維持本執行契約。我以 ctx.memo.longTerm.learn(k, v) / forget(k) / done(id, summary) / hasDone(id) / deadEnd(approach, reason) / pruneDeadEnds(indices) 管理長期記憶，以 ctx.memo.hot.set(k, v, ttlTurns) / remove(k) 管理熱記憶，以 ctx.memo.context.select({recentCount, archiveIds}) 選擇後續展開的歷史。
4. 我以 ctx.archive.count / get(index) / range(from, to) / search(keyword) 查詢冷歸檔，以 ctx.invoke(methodName, args, previous) 呼叫功能；previous 預設沿用上一次執行結果。我以 ctx.say(text, attachment) 即時發送進度，並以 return 提交最終答覆。我可以使用 ctx.log(...)、ctx.budget.retriesLeft、ctx.control.setRetriesLeft(n) 與 ctx.signal 管理執行。
5. 我以 tab 縮排，採用 C# 命名風格與明確布林條件，每個 if 都使用大括號。我以 let、for 和 if 寫程式碼，回覆文字沿用目前對話語言。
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
		let prompt='';
		let options=new Options();
		let parts=[
			this.GetKernelInstruction()
			, `[我演進的指令 SelfDirective]\n${snapshot.SelfDirective}`
			, `[我的長期記憶 Turn ${snapshot.Turn}]\n我歸納的知識 Facts: ${JSON.stringify(snapshot.LongTerm.Facts)}\n我完成的里程碑 Milestones: ${JSON.stringify(snapshot.LongTerm.Milestones)}\n我記錄的失敗經驗 DeadEnds: ${JSON.stringify(snapshot.LongTerm.DeadEnds)}`
			, `[我的熱記憶 Hot / 具 TTL]\n${JSON.stringify(snapshot.Hot)}`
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
			parts.push(`[我保存的冷歸檔] 我共有 ${prior.length} 則歷史，可用 ctx.archive 檢索。我依 ContextPolicy ${JSON.stringify(snapshot.ContextPolicy)} 展開：\n${history}`);
			if (null!=context.Message.Attachment) {
				parts.push(`[我收到的本輪附件]\n${JSON.stringify(context.Message.Attachment)}`);
			}
			if (context.Message.Sender==='external') {
				prompt=context.Message.Text;
			}
			else {
				parts.push(`[我收到的內部訊息]\n${context.Message.Text}`);
			}
			Object.assign(options, await $this.m_requestOptions(context.Message.Attachment));
		}
		else if (context.Kind==='startup') {
			parts.push(`[我正在啟動]\n我將以 ${context.Language??'en'} 說明自己對系統的瞭解。`);
		}
		else {
			parts.push(`[我收到的事件通知]\n我收到的事件：${context.Event}\n我取得的結果：${JSON.stringify(context.Value)}\n我保存了 ${context.Messages?.length??0} 則對話，可用 ctx.archive 查詢。我沿用目前對話語言回答。`);
		}
		if (null!==turn.Plan) {
			let last=turn.Plan.IsLastStep();
			parts.push(`[我的進行中執行計畫] 我目前在第 ${turn.Plan.CurrentIndex+1} / ${turn.Plan.Steps.length} 步：${turn.Plan.Steps[turn.Plan.CurrentIndex]}\n我延續計畫的理由：${turn.Plan.Reason}\n我已取得的結果：${JSON.stringify(turn.Plan.Findings)}\n${true===last?'我在這一步 return 最終答覆。':'我完成這一步後 return ctx.next(探索結果)。'}`);
		}
		if (snapshot.Trace.length>0) {
			parts.push(`[我本輪已呼叫的方法軌跡]\n${JSON.stringify(snapshot.Trace)}`);
		}
		if (null!==turn.Retrial.Error) {
			parts.push(`[我前次執行的結果] 我還有 ${turn.Retrial.Left} 次嘗試機會。\n我遇到的錯誤：${turn.Retrial.Error}\n我記錄的日誌：${JSON.stringify(turn.Retrial.Logs)}\n我參照方法軌跡沿用已完成結果，接著處理尚待完成的部分。\n我前次輸出的程式碼：\n${turn.Retrial.Code??''}`);
		}
		options.systemInstruction=parts.join('\n\n');
		return new Request(prompt, options);
	};

	_['protected'].ExplainFailure=async function (turn) {
		let snapshot=_(this).m_memo.Snapshot();
		let instruction=`我已完成最後一次嘗試。我以簡潔自然語言說明目前進度與失敗原因。\n我記錄的軌跡：${JSON.stringify(snapshot.Trace)}\n我遇到的最後錯誤：${turn.Retrial.Error}`;
		try {
			let response=await Flow.generate.text('', new Options(instruction));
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
