var Assistant=Function.extend(Participant, function () {
	var _=this(Assistant);
	Assistant=_[Assistant];

	function Assistant(execute, requestOptions, attachment, target) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_requestOptions=requestOptions;
		$this.m_attachment=attachment;
		$this.m_debugger=target;
	}

	_['public'].Process=async function (message, messages, turn, reply) {
		let request=await _(this).GetConversationRequest({Message:message, Messages:messages});
		request.Reply=reply;
		request.Complete=(response, result) => reply(response, _(this).m_attachment(result));
		return _(this).Retry(request, turn?.signal);
	};

	_['public'].Start=function (language, turn, reply, complete) {
		let request=_(this).GetStartupRequest({Language:language});
		request.Reply=reply;
		request.Complete=complete;
		return _(this).Retry(request, turn?.signal);
	};

	_['public'].Notify=async function (event, value, messages, turn, reply, complete) {
		let request=await _(this).GetNotificationRequest({Messages:messages, Event:event, Value:value});
		request.Reply=reply;
		request.Complete=complete;
		return _(this).Retry(request, turn?.signal);
	};

	_['protected'].Retry=async function (request, signal, left=3, attempted=null) {
		if (true===signal?.aborted) {
			return null;
		}
		if (16<request.Continuations) {
			request.Complete?.(new Assistant.Response({Reply:'Assistant continuation limit reached.'}), request.LastResult);
			return;
		}
		if (1>left) {
			return _(this).Finish(request, signal, attempted);
		}
		let current=_(this).GetContinuation(request, attempted);
		let raw=(await Flow.generate.text(current.Prompt, current.Options))?.text;
		(_(this).m_debugger).RecordResponse(raw);
		if (true===signal?.aborted) {
			return null;
		}
		let response;
		try {
			response=JSON.parse(String.IsNullOrEmpty(raw)?'{}':raw);
		}
		catch (error) {
			(ThrowHelper.Log).call(_(this).m_debugger, error);
			return await _(this).Retry(request, signal, left-1, error);
		}
		return _(this).Invoke(request, response, signal, left);
	};

	_['protected'].Invoke=async function (request, response, signal, left) {
		if (String.IsNullOrEmpty(response?.MethodName)) {
			request.Complete?.(response, request.LastResult);
			return;
		}
		if (false===String.IsNullOrEmpty(response?.Reply)) {
			request.Reply?.(response);
		}
		if (true===signal?.aborted) {
			return null;
		}
		try {
			request.LastResult=await _(this).m_execute(response.MethodName, response.Arguments, request.LastResult);
			(request.Completed).push({MethodName:response.MethodName, Result:_(this).GetResultText(request.LastResult, response.MethodName==='Debugger.Read'), Failed:false});
		}
		catch (error) {
			(ThrowHelper.Log).call(_(this).m_debugger, error);
			request.LastResult=null;
			(request.Completed).push({MethodName:response.MethodName, Failed:true
				, Result:error?.message??(String===error?.constructor?error:'')});
		}
		let attempted=(request.Completed).at(-1);
		if (false===attempted.Failed) {
			request.Continuations++;
		}
		return await _(this).Retry(request, signal, true===attempted.Failed?left-1:3, true===attempted.Failed?attempted:null);
	};

	_['protected'].Finish=async function (request, signal, attempted) {
		let prompt=`${request.Prompt}
已完成的方法與實際結果：
${JSON.stringify(request.Completed)}
最近失敗：
${_(this).GetResultText(attempted)}`;
		let options={...request.Options, systemInstruction:'請說明實際結果與失敗，不再呼叫方法。'};
		let raw=(await Flow.generate.text(prompt, options))?.text;
		(_(this).m_debugger).RecordResponse(raw);
		if (true===signal?.aborted) {
			return null;
		}
		request.Complete?.(new Assistant.Response({Reply:raw??''}), request.LastResult);
	};

	_['protected'].GetResultText=function (value, isError=false) {
		if ((true===isError)||(value instanceof Error)||(null!=value?.stack)) {
			let cause=null==value?.cause?'':`\nCause: ${value.cause}`;
			let stack=null==value?.stack?'':`\nStack:\n${value.stack}`;
			return `${String(value??'')}${cause}${stack}`;
		}
		return String===value?.constructor?value:JSON.stringify(value)??String(value);
	};

	_['public'].GetInstruction=function () {
		return `
為了完成任務，我先依已記得且成功的用法使用現有方法；不確定時才以 TypeLoader.GetNames 確認已載入類型，必要時以 TypeLoader.GetSourceAsync（Arguments 為類型名稱）閱讀與任務相關的原始碼。MethodName 填入實際存在的「類型名稱.方法名稱」，Arguments 依該方法提供；載入類型的公開靜態方法可按需取用第二參數 input，其中影像可由 input?.image??input?.artifact 取得，只有 mediaId 而沒有內容時再取得 base64。我根據每次呼叫的實際結果決定是否接續；方法失敗時先依當回合取得的錯誤修正，缺少細節才以 Debugger.Read（Arguments 自 0 起）查閱紀錄。

需要一次性程式時，我可直接呼叫已載入的 ExecuteScript.Run；現有方法不足且需要可重用的新類型時，我已記得或者需要重新閱讀 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw，並依 Function.extend.js 及現有 extensions 編寫公開靜態方法，再以 TypeLoader.Install 安裝，Arguments 為 {"name":"類型名稱","source":"完整 JavaScript 原碼"}；source 作為 JSON 字串時須跳脫換行。安裝後以該方法的實際名稱呼叫，需要還原上一版本時使用 TypeLoader.Revert。若未明確要求生成，我優先以非生成方式處理媒體；效果不理想或確實需要生成素材時，影像使用 ImageService.Generate（{prompt,aspectRatio,useCurrentImage}），影片使用 VideoService.Generate（{prompt,aspectRatio,durationSeconds,resolution}）。

現在，我將以 ${JSON.stringify(new Assistant.Response({Reply:'回覆內容'}))} 的結構輸出單一可由 JSON.parse 直接解析的字串。需要先說明再執行方法時，Reply 與 MethodName 可以同時提供；不附加 Markdown 或其他文字。
`;
	};

	_['protected'].GetConversationRequest=async function (data) {
		let prior=data.Messages.filter((entry) => entry!==data.Message);
		let history=prior.slice(-8).map((entry) => {
			let attachment=null!=entry.Attachment?`
附件：${JSON.stringify(entry.Attachment)}
`:'';
			return `${entry.Sender}: ${entry.Text}${attachment}`;
		}).join('\n\n');
		let attachment=null!=data.Message.Attachment?`
本輪附件：${JSON.stringify(data.Message.Attachment)}
`:'';
		let prompt=`
先前對話：
${history}
本輪要求：
${data.Message.Text}
${attachment}
`;
		let options={systemInstruction:this.GetInstruction()};
		Object.assign(options, await _(this).m_requestOptions(data.Message.Attachment));
		return new Assistant.Request(prompt, options);
	};

	_['protected'].GetStartupRequest=function (data) {
		return new Assistant.Request(`
請以 ${data.Language??'en'} 簡短回報已就緒。
`
			, {systemInstruction:this.GetInstruction()});
	};

	_['protected'].GetNotificationRequest=async function (data) {
		let recent=data.Messages.map((entry) => `${entry.Sender}: ${entry.Text}`).join('\n');
		let options={systemInstruction:this.GetInstruction()};
		Object.assign(options, await _(this).m_requestOptions(_(this).m_attachment(data.Value)));
		let result=((data.Value instanceof Error)||(null!=data.Value?.stack))?_(this).GetResultText(data.Value, true):JSON.stringify(data.Value);
		return new Assistant.Request(`
最近對話：
${recent}
事件：${data.Event}
實際結果：${result}
請依目前對話語言，根據實際結果回答。
`
			, options);
	};

	_['protected'].GetContinuation=function (request, attempted) {
		let completed=request.Completed;
		let current=request;
		if (0<completed.length) {
			current=new Assistant.Request(`
${request.Prompt}
已完成的方法與實際結果：
${completed.map((entry) => `
${entry.MethodName} ${entry.Failed?'執行失敗':'的實際回傳'}：
${entry.Result}
`).join('\n')}
請依這些結果決定是否需要下一個方法，或根據結果回答。
${true===completed.at(-1)?.Failed?'上一個方法失敗，請根據上方錯誤訊息修正；缺少細節時再以 Debugger.Read，Arguments 自 0 起查閱紀錄。':''}
`
				, request.Options);
		}
		if (attempted instanceof Error) {
			current=new Assistant.Request(`${current.Prompt}
上一個回應無法由 JSON.parse 解析：
請重新回答，只回傳 JSON 物件，不要以文字或 Markdown 包裹。
`, current.Options);
		}
		return current;
	};

	_['protected'].m_execute=null;
	_['protected'].m_requestOptions=null;
	_['protected'].m_attachment=null;
	_['protected'].m_debugger=null;

	var Request=Function.extend(Object, function () {
		var _=this(Request);
		Request=_[Request];

		function Request(prompt, options) {
			_['base'].apply(this, arguments);
			this.Prompt=prompt??'';
			this.Options=options??null;
			this.Completed=[];
			this.LastResult=null;
			this.Continuations=0;
			this.Reply=null;
			this.Complete=null;
		}

		_['public'].Prompt='';
		_['public'].Options=null;
		_['public'].Completed=null;
		_['public'].LastResult=null;
		_['public'].Continuations=0;
		_['public'].Reply=null;
		_['public'].Complete=null;
	});

	var Response=Function.extend(Object, function () {
		var _=this(Response);
		Response=_[Response];

		function Response(value) {
			_['base'].apply(this, arguments);
			this.Reply=value?.Reply??'';
			this.MethodName=value?.MethodName??null;
			this.Arguments=value?.Arguments??null;
		}

		_['public'].Reply='';
		_['public'].MethodName=null;
		_['public'].Arguments=null;

		_['public'].toJSON=function () {
			return {Reply:this.Reply, MethodName:this.MethodName, Arguments:this.Arguments};
		};
	});

	Assistant.Request=Request;
	Assistant.Response=Response;
});
