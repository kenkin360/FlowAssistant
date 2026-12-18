var Assistant=Function.extend(Participant, function () {
	var _=this(Assistant);
	Assistant=_[Assistant];

	function Assistant(execute, requestOptions, attachment) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_requestOptions=requestOptions;
		$this.m_attachment=attachment;
	}

	_['public'].Process=function (message, messages, turn, reply) {
		return this.Consult({Kind:'conversation', Message:message, Messages:messages.filter((entry) => entry!==message)}, turn, reply
			, (response, result) => reply(response, _(this).m_attachment(result)));
	};

	_['public'].Start=function (language, turn, reply, complete) {
		return this.Consult({Kind:'startup', Language:language}, turn, reply, complete);
	};

	_['public'].Notify=function (event, value, messages, turn, reply, complete) {
		return this.Consult({Kind:'notification', Messages:messages, Event:event, Value:value}, turn, reply, complete);
	};

	Assistant.RequestResponse=async function (data, completed, options, signal) {
		for (let attempt=0; attempt<3; attempt++) {
			let reply=await Flow.generate.text(Assistant.Serialize(data, completed, 0<attempt), options);
			if (true===signal?.aborted) {
				return null;
			}
			try {
				return JSON.parse(reply?.text);
			}
			catch (error) {
				ThrowHelper.Report(error, 'assistantInvalidResponse');
			}
		}
		ThrowHelper.Throw(DisplayText.GetText(navigator.language, 'assistantInvalidResponse'));
	};

	Assistant.Serialize=function (data, completed, invalid) {
		let ancestors=[];
		return JSON.stringify({...data, MethodResults:completed, InvalidResponse:invalid}, function (key, value) {
			if ((key==='stack')||(key==='Stack')) {
				return undefined;
			}
			if (BigInt===value?.constructor) {
				return String(value);
			}
			if (Object(value)===value) {
				ancestors.length=ancestors.lastIndexOf(this)+1;
				if (true===ancestors.includes(value)) {
					return null;
				}
				ancestors.push(value);
			}
			return value;
		});
	};

	_['public'].Consult=async function (data, turn, reply, complete) {
		let $this=_(this);
		let completed=[];
		let result=null;
		let options=data.Kind==='conversation'?await $this.m_requestOptions((data.Message).Attachment):null;
		options={...options, systemInstruction:this.GetInstruction(data.Language)};
		for (; true!==turn?.signal.aborted; ) {
			let response=await Assistant.RequestResponse(data, completed, options, turn?.signal);
			if (true===turn?.signal.aborted) {
				return;
			}
			if (0===(response?.MethodName?.length??0)) {
				complete?.(response, result);
				return;
			}
			if (0<(response?.Reply?.length??0)) {
				reply(response);
			}
			if (true===turn?.signal.aborted) {
				return;
			}
			result=await $this.Invoke(response, result, completed);
		}
	};

	_['protected'].Invoke=async function (response, previous, completed) {
		let name=response.MethodName;
		let message;
		try {
			let result=await _(this).m_execute(name, response.Arguments, previous);
			if (false!==result?.success) {
				completed.push([name, false, result]);
				return result;
			}
			message=Diagnostics.GetMessage(result.error);
		}
		catch (error) {
			ThrowHelper.Report(error, name);
			message=Diagnostics.GetMessage(error);
		}
		let truncated=512<message.length;
		completed.push([name, true, truncated?message.slice(0, 512).replace(/[\uD800-\uDBFF]$/, ''):message, truncated]);
		return null;
	};

	_['public'].GetInstruction=function (locale=navigator.language) {
		return DisplayText.GetText(locale, 'assistantInstruction');
	};

	_['protected'].m_execute=null;
	_['protected'].m_requestOptions=null;
	_['protected'].m_attachment=null;
});
