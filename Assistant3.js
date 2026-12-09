var Assistant3=Function.extend(Participant, function () {
	var _=this(Assistant3);
	Assistant3=_[Assistant3];

	function Assistant3(execute, getMedia, attachment, bootstrapDirective, runScript) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_getMedia=getMedia;
		$this.m_attachment=attachment;
		$this.m_runScript=runScript;
		$this.m_memo=new CognitiveMemo(bootstrapDirective??Assistant3.DefaultBootstrapDirective());
	}

	Assistant3.DefaultBootstrapDirective=function () {
		return `
為了完成任務我會先以成功的經驗達成目標，對於系統已具備的功能我會透過 ctx.Invoke('Modules.GetInstances') 查看目前載入的類型，必要時以 Modules.ReadAsync，Arguments 為類型名稱，閱讀原始碼並記得用法。
ctx.Invoke('Modules.GetInstances') 回傳的是 Resource.Module 實例，檢查時需讀取各實例的 GetName() 與 IsLoaded()；序列化成 {} 並不表示清單為空。檢查 OpenCV 時若 Modules.Default.Get('cv') 是 Promise，需由呼叫端等待後再讀取 Mat。
若要達成非現成方法已提供的目的而需要編寫新模組時，我已記得或者需要重新閱讀 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw
並依 Function.extend.js 的用法，以及現有 extensions 為範本來編寫可達成目標的新模組並使用 Modules.InstallAsync 安裝自行編寫的模組，Arguments 為 {"name":"類型名稱","source":"完整 JavaScript 原碼","sourceType":"javascript"}。source 是 JSON 字串，其中的換行以 \\n 表示。
我知道已載入的功能直接呼叫；未載入的功能才按需安裝，而不需要重複呼叫 Modules.InstallAsync 載入原始碼相同的模組，例如專案的 extensions 已預先備有 DrawRectangle、Upscale、ExecuteScript 等功能，若還未安裝我會在第一次需要用到時安裝。
安裝完成後以 MethodName: 類型名稱.Run 呼叫，並依實際結果答覆。若要透過 Modules 呼叫該類型，公開靜態 Run(args)。
需要還原上一個模組安裝版本時，我會使用 Modules.RollbackAsync。
若非因明確要求生成則我會依照以上原則優先以非生成方式處理各種媒體編輯，如果效果不理想或是確實有素材生成需要我也知道生成的方式有:
生成影像時使用 MethodName: ImageService.Generate，Arguments 為 {prompt,aspectRatio}；可選 useCurrentImage: true，以目前選取的影像作參考。
生成影片時使用 MethodName: VideoService.Generate，Arguments 為 {prompt,aspectRatio,durationSeconds,resolution}。
`;
	};

	_['public'].Process=function (message, messages, turn, post) {
		let context=new ContextRecord('conversation', message, messages);
		return this.Consult(context, turn, post);
	};

	_['public'].Notify=function (event, value, messages, turn, post) {
		if (null==value) {
			return;
		}
		let context=new ContextRecord('notification', null, messages);
		context.Event=event;
		context.Value=value;
		return this.Consult(context, turn, post);
	};

	_['public'].Consult=function (context, turn, post) {
		_(this).m_memo.BeginTurn();
		return _(this).Resolve(new TurnState(context, turn?.signal??null
			, (text, attachment) => post(text, _(this).m_attachment(attachment)??attachment), 4, null));
	};

	_['public'].GetKernelInstruction=function (depthLeft) {
		return `
每次輸出 JavaScript 函式本體。腳本由 async 函式執行，可以 await；不用 return，也不以 return 值控制流程或傳送答覆。
我透過 await ctx.Invoke(methodName, args, previous) 呼叫功能，previous 預設沿用前一次呼叫結果。執行結果尚未確定時，不預先寫出依賴結果的判斷。
若無法在本層完成，先用程式碼處理已知部分，再以 await ctx.Next(observation) 讓下一層根據當時取得的資訊思考；下一層把暫時結果放進 ctx.Findings，這個呼叫才會回傳該陣列。我在 await 後根據實際結果決定後續步驟，也可以再呼叫 Next。Next 剩餘深度：${depthLeft}。若剩餘深度為零，改用現有方法嘗試，並回報已知結果或無法達成的原因。
${depthLeft===4?'我在頂層，使用 ctx.Post(text, attachment) 向對話發出最後答覆。':'我在內層，只能將結果加入 ctx.Findings，讓上一層繼續處理；不可向對話發送答覆。'}
每一層共用 ctx.Memo。可用 ctx.Memo.Snapshot()、GetDirective() / SetDirective(text)、Learn(key, value) / Forget(key)、MarkDone(id, summary) / HasDone(id)、RecordDeadEnd(approach, reason) / PruneDeadEnds(indices)、SetHot(key, value, ttlTurns) / RemoveHot(key)、SetContextPolicy(recentCount, archiveIds)。Memo 留給跨回合資訊，本次任務的暫時結果使用 Findings 和局部變數。ctx.Archive 是先前訊息的陣列；另可使用 ctx.Signal。程式碼不用 const，不直接寫入 globalThis。
`;
	};

	_['protected'].Resolve=async function (turn) {
		let $this=_(this);
		if (true===turn.Signal?.aborted) {
			return turn.Findings;
		}
		if (turn.RetryLeft<1) {
			return $this.CompleteFailure(turn);
		}
		let request=await $this.BuildRequest(turn);
		if (0===request[0].length) {
			return $this.Retry(turn, '', 'The request is empty.');
		}
		let options=JSON.parse(JSON.stringify(request[1]));
		let raw=(await Flow.generate.text(request[0], options))?.text;
		if (true===turn.Signal?.aborted) {
			return turn.Findings;
		}
		let code=Assistant3.StripCodeFence(raw);
		let script=`return (async function (ctx) {
${code}
}).call(this, args.context);`;
		let context=new ExecutionContext($this.m_execute, $this.m_memo, turn
			, (observation) => $this.Resolve(new TurnState(turn.Context, turn.Signal, turn.Post
				, turn.DepthLeft-1, observation)));
		try {
			let execution=$this.m_runScript(script, context);
			if (false===execution.success) {
				return $this.Retry(turn, code, String(execution.stack??execution.error));
			}
			await execution.result;
			if (true===turn.Signal?.aborted) {
				return turn.Findings;
			}
			if ((null===turn.Observation)&&(turn.Posted<1)) {
				return $this.Retry(turn, code, 'The top level must call ctx.Post.');
			}
			if ((null!==turn.Observation)&&(turn.Findings.length<1)) {
				return $this.Retry(turn, code, 'The inner level must add a finding.');
			}
			return turn.Findings;
		}
		catch (error) {
			if (true===turn.Signal?.aborted) {
				return turn.Findings;
			}
			ThrowHelper.Report(error, 'Assistant3 execution failed:');
			if (turn.Posted>0) {
				return $this.CompleteFailure(turn);
			}
			return $this.Retry(turn, code, String(error?.stack??error?.message??error));
		}
	};

	_['protected'].Retry=function (turn, code, error) {
		turn.Findings.length=0;
		turn.RetryLeft-=1;
		turn.Code=code;
		turn.Error=error;
		return _(this).Resolve(turn);
	};

	_['protected'].CompleteFailure=function (turn) {
		if (true===turn.Signal?.aborted) {
			return turn.Findings;
		}
		if (null!==turn.Observation) {
			throw new Error(turn.Error??'The inner level could not complete.');
		}
		turn.Post('Unable to complete the request. See Debug for the error details.');
		return turn.Findings;
	};

	_['protected'].BuildRequest=async function (turn) {
		let $this=_(this);
		let context=turn.Context;
		let snapshot=$this.m_memo.Snapshot();
		let prompt='';
		let options=new Options();
		let parts=[this.GetKernelInstruction(turn.DepthLeft)];
		let data={Turn:snapshot.Turn};
		if (snapshot.SelfDirective.length>0) {
			parts.push(snapshot.SelfDirective);
		}
		data.LongTerm=snapshot.LongTerm;
		data.Hot=snapshot.Hot;
		if (context.Kind==='conversation') {
			let prior=context.Messages.filter((entry) => entry!==context.Message);
			let selected=snapshot.ContextPolicy.ArchiveIds.filter((index) => index<prior.length);
			let start=Math.max(0, prior.length-snapshot.ContextPolicy.RecentCount);
			for (let index=start; index<prior.length; index++) {
				if (false===selected.includes(index)) {
					selected.push(index);
				}
			}
			let history=selected.sort((left, right) => left-right).map((index) => {
				let message=prior[index];
				let entry={Index:index, Sender:message.Sender.Name, Text:message.Text};
				if (null!=message.Attachment) {
					entry.Attachment=message.Attachment;
				}
				return entry;
			});
			if (prior.length>0) {
				data.ArchiveCount=prior.length;
				if (history.length>0) {
					data.History=history;
				}
			}
			if (null!=context.Message.Attachment) {
				data.Attachment=context.Message.Attachment;
			}
			prompt=context.Message.Text;
		}
		else {
			prompt=JSON.stringify(context.Value)??'';
			data.Event=context.Event;
			data.ArchiveCount=context.Messages?.length??0;
		}
		let attachment=context.Message?.Attachment??context.Value;
		let media=attachment instanceof Media?attachment:$this.m_getMedia();
		if (media instanceof Media) {
			data.Media=media;
			if (null!=media.Data) {
				if (media instanceof Media.Image) {
					options.images=[new MediaInput(await media.ToBase64(), media.MimeType)];
				}
				else if (media instanceof Media.Video) {
					options.videos=[new MediaInput(await media.ToBase64(), media.MimeType)];
				}
			}
		}
		data.Trace=snapshot.Trace;
		if (null!==turn.Error) {
			data.RetryLeft=turn.RetryLeft;
			data.Error=turn.Error;
			data.Code=turn.Code;
		}
		if (null!==turn.Observation) {
			prompt=JSON.stringify(turn.Observation)??String(turn.Observation);
		}
		parts.push(JSON.stringify(data));
		options.systemInstruction=parts.join('\n\n');
		return [prompt, options];
	};

	Assistant3.StripCodeFence=function (value) {
		let code=String(value??'').trim();
		let match=/^```(?:javascript|js)?\s*\n([\s\S]*?)\n```$/i.exec(code);
		return null===match?code:match[1];
	};

	_['protected'].m_execute=null;
	_['protected'].m_getMedia=null;
	_['protected'].m_attachment=null;
	_['protected'].m_runScript=null;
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
		_['public'].Event=null;
		_['public'].Value=null;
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
		_['public'].videos=undefined;
	});

	var MediaInput=Function.extend(Object, function () {
		var _=this(MediaInput);
		MediaInput=_[MediaInput];

		function MediaInput(base64, mimeType) {
			_['base'].apply(this, arguments);
			this.base64=base64;
			this.mimeType=mimeType;
		}

		_['public'].base64='';
		_['public'].mimeType='';
	});

	var TurnState=Function.extend(Object, function () {
		var _=this(TurnState);
		TurnState=_[TurnState];

		function TurnState(context, signal, post, depthLeft, observation) {
			_['base'].apply(this, arguments);
			this.Context=context;
			this.Signal=signal;
			this.Post=post;
			this.DepthLeft=depthLeft;
			this.Observation=observation;
			this.Findings=[];
			this.Posted=0;
			this.RetryLeft=3;
		}

		_['public'].Context=null;
		_['public'].Signal=null;
		_['public'].Post=null;
		_['public'].DepthLeft=0;
		_['public'].Observation=null;
		_['public'].Findings=null;
		_['public'].Posted=0;
		_['public'].RetryLeft=0;
		_['public'].Code=null;
		_['public'].Error=null;
	});

	var ExecutionContext=Function.extend(Object, function () {
		var _=this(ExecutionContext);
		ExecutionContext=_[ExecutionContext];

		function ExecutionContext(execute, memo, turn, next) {
			_['base'].apply(this, arguments);
			let $this=_(this);
			$this.m_execute=execute;
			$this.m_memo=memo;
			$this.m_turn=turn;
			$this.m_next=next;
			this.Signal=turn.Signal;
			this.Attachment=turn.Context.Message?.Attachment??turn.Context.Value??null;
			this.Findings=turn.Findings;
			this.Memo=memo;
			this.Archive=turn.Context.Messages.filter((entry) => entry!==turn.Context.Message);
		}

		_['protected'].EnsureActive=function () {
			if (true===_(this).m_turn.Signal?.aborted) {
				throw new Error('Aborted.');
			}
		};

		_['public'].Next=function (observation) {
			_(this).EnsureActive();
			if (_(this).m_turn.DepthLeft<1) {
				throw new Error('No further depth is available.');
			}
			return _(this).m_next(observation??'Continue the current request.');
		};

		_['public'].Invoke=async function (methodName, args, previous) {
			_(this).EnsureActive();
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

		_['public'].Post=function (value, attachment) {
			_(this).EnsureActive();
			let turn=_(this).m_turn;
			if (null!==turn.Observation) {
				throw new Error('Only the top level can post.');
			}
			turn.Posted+=1;
			turn.Post(String(value??''), attachment??null);
		};

		_['public'].Signal=null;
		_['public'].Attachment=null;
		_['public'].Findings=null;
		_['public'].Memo=null;
		_['public'].Archive=null;
		_['protected'].m_execute=null;
		_['protected'].m_memo=null;
		_['protected'].m_turn=null;
		_['protected'].m_next=null;
	});
});
